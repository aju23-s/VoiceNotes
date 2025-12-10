// Check browser support for Speech Recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;
let isRecording = false;
let savedNotes = JSON.parse(localStorage.getItem('voiceNotes')) || [];

// DOM Elements
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const status = document.getElementById('status');
const noteText = document.getElementById('noteText');
const saveBtn = document.getElementById('saveBtn');
const clearBtn = document.getElementById('clearBtn');
const savedNotesList = document.getElementById('savedNotesList');
const exportPdfBtn = document.getElementById('exportPdfBtn');
const exportTxtBtn = document.getElementById('exportTxtBtn');
const manualInput = document.getElementById('manualInput');
const addManualText = document.getElementById('addManualText');
const languageSelect = document.getElementById('languageSelect');

// Enhanced punctuation variables
let lastResultTime = 0;
let sentenceEnded = true;
let pauseCounter = 0;
const PAUSE_THRESHOLD = 1000; // 1 second for comma
const SENTENCE_PAUSE_THRESHOLD = 2000; // 2 seconds for period
const QUESTION_WORDS = ['what', 'when', 'where', 'why', 'how', 'who', 'which', 'can', 'could', 'would', 'should', 'is', 'are', 'was', 'were', 'do', 'does', 'did'];

// Initialize the app
function init() {
    if (!SpeechRecognition) {
        showError("Sorry, your browser doesn't support speech recognition. Please try Chrome or Edge.");
        return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;

    // Set initial language
    recognition.lang = languageSelect.value;

    setupEventListeners();
    displaySavedNotes();
}

function setupEventListeners() {
    startBtn.addEventListener('click', startRecording);
    stopBtn.addEventListener('click', stopRecording);
    saveBtn.addEventListener('click', saveNote);
    clearBtn.addEventListener('click', clearNote);
    exportPdfBtn.addEventListener('click', exportAllAsPdf);
    exportTxtBtn.addEventListener('click', exportAllAsTxt);
    addManualText.addEventListener('click', addManualTextToNote);

    // Add event listener for language change
    languageSelect.addEventListener('change', function () {
        if (recognition) {
            recognition.lang = this.value;
            status.textContent = `Language changed to: ${this.options[this.selectedIndex].text}`;

            // If currently recording, restart with new language
            if (isRecording) {
                recognition.stop();
                setTimeout(() => {
                    recognition.start();
                }, 100);
            }
        }
    });

    recognition.onresult = handleRecognitionResult;
    recognition.onerror = handleRecognitionError;
    recognition.onend = handleRecognitionEnd;
}

function startRecording() {
    try {
        // Ensure current language is set
        recognition.lang = languageSelect.value;

        // Reset punctuation tracking
        lastResultTime = Date.now();
        sentenceEnded = true;
        pauseCounter = 0;

        recognition.start();
        startBtn.disabled = true;
        stopBtn.disabled = false;
        startBtn.classList.add('recording');
        status.textContent = `Recording in ${languageSelect.options[languageSelect.selectedIndex].text}... Speak now!`;
        isRecording = true;
    } catch (error) {
        showError(`Error starting recording: ${error.message}`);
        resetRecordingState();
    }
}

function stopRecording() {
    recognition.stop();
    resetRecordingState();
    status.textContent = 'Recording stopped';

    // Add final period if needed
    addFinalPunctuation();
}

function resetRecordingState() {
    startBtn.disabled = false;
    stopBtn.disabled = true;
    startBtn.classList.remove('recording');
    isRecording = false;
}

// Enhanced handleRecognitionResult function with better punctuation
function handleRecognitionResult(event) {
    const currentTime = Date.now();
    const timeSinceLastResult = currentTime - lastResultTime;

    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
            // Process the transcript with punctuation logic
            let processedTranscript = processTranscriptWithPunctuation(transcript, timeSinceLastResult);
            finalTranscript += processedTranscript;
        } else {
            interimTranscript += transcript;
        }
    }

    // Update the textarea with the recognized text
    if (finalTranscript) {
        noteText.value += finalTranscript;
        status.textContent = 'Speech recognized!';
    }

    // Show interim results in status
    if (interimTranscript) {
        status.textContent = `Listening: ${interimTranscript}`;

        // Count pauses in interim results
        if (interimTranscript.trim() === '' && timeSinceLastResult > 800) {
            pauseCounter++;
            if (pauseCounter > 2) {
                status.textContent = 'Listening... (pause detected)';
            }
        } else {
            pauseCounter = 0;
        }
    }

    // Scroll to bottom of textarea
    noteText.scrollTop = noteText.scrollHeight;
    lastResultTime = currentTime;
}

// Enhanced punctuation processing
function processTranscriptWithPunctuation(transcript, timeSinceLastResult) {
    let processedTranscript = transcript;

    // Check if we should add punctuation due to pause
    if (timeSinceLastResult > SENTENCE_PAUSE_THRESHOLD && !sentenceEnded) {
        processedTranscript = '. ' + capitalizeFirstLetter(processedTranscript);
        sentenceEnded = false;
    } else if (timeSinceLastResult > PAUSE_THRESHOLD && !sentenceEnded) {
        processedTranscript = ', ' + processedTranscript;
    } else {
        processedTranscript = ' ' + processedTranscript;
    }

    // Capitalize first letter of new sentences
    if (sentenceEnded && processedTranscript.length > 0) {
        processedTranscript = capitalizeFirstLetter(processedTranscript);
        sentenceEnded = false;
    }

    // Detect questions
    if (isQuestion(processedTranscript)) {
        // Remove any existing punctuation and add question mark
        processedTranscript = processedTranscript.replace(/[.,!?]$/, '') + '? ';
        sentenceEnded = true;
    }

    return processedTranscript;
}

function isQuestion(transcript) {
    const lowerTranscript = transcript.toLowerCase().trim();
    return QUESTION_WORDS.some(word =>
        lowerTranscript.startsWith(word) ||
        lowerTranscript.includes('?')
    );
}

function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

function addFinalPunctuation() {
    const text = noteText.value.trim();
    if (text.length === 0) return;

    const lastChar = text[text.length - 1];

    // If the last character isn't sentence-ending punctuation, add a period
    if (!['.', '!', '?'].includes(lastChar)) {
        noteText.value = text + '. ';
        sentenceEnded = true;
    }
}

function handleRecognitionError(event) {
    console.error('Speech recognition error', event.error);
    let errorMessage = `Error: ${event.error}`;

    if (event.error === 'not-allowed') {
        errorMessage = 'Microphone access denied. Please allow microphone access to use voice recognition.';
    } else if (event.error === 'audio-capture') {
        errorMessage = 'No microphone found. Please ensure a microphone is connected.';
    }

    showError(errorMessage);
    resetRecordingState();
}

function handleRecognitionEnd() {
    if (isRecording) {
        // If still supposed to be recording, restart
        try {
            recognition.start();
        } catch (error) {
            console.error('Error restarting recognition:', error);
            resetRecordingState();
        }
    }
}

function saveNote() {
    const text = noteText.value.trim();
    if (!text) {
        alert('Please add some text before saving.');
        return;
    }

    // Ensure the note ends with proper punctuation
    const lastChar = text[text.length - 1];
    if (!['.', '!', '?'].includes(lastChar)) {
        noteText.value = text + '.';
    }

    const note = {
        id: Date.now(),
        title: `Note ${savedNotes.length + 1}`,
        content: noteText.value,
        date: new Date().toLocaleString()
    };

    savedNotes.push(note);
    localStorage.setItem('voiceNotes', JSON.stringify(savedNotes));
    displaySavedNotes();

    // Clear the current note
    noteText.value = '';
    sentenceEnded = true; // Reset for next note
    status.textContent = 'Note saved successfully!';

    setTimeout(() => {
        status.textContent = 'Click "Start Recording" to begin';
    }, 2000);
}

function clearNote() {
    if (noteText.value && !confirm('Are you sure you want to clear the current note?')) {
        return;
    }
    noteText.value = '';
    sentenceEnded = true;
}

function addManualTextToNote() {
    const text = manualInput.value.trim();
    if (!text) {
        alert('Please enter some text to add.');
        return;
    }

    // Add proper spacing and punctuation
    if (noteText.value.length > 0) {
        const lastChar = noteText.value[noteText.value.length - 1];
        if (!['.', '!', '?', ' ', '\n'].includes(lastChar)) {
            noteText.value += '. ';
        } else if (lastChar !== ' ') {
            noteText.value += ' ';
        }
    }

    noteText.value += text;
    manualInput.value = '';
    noteText.scrollTop = noteText.scrollHeight;
    status.textContent = 'Manual text added!';
    sentenceEnded = false;
}

function displaySavedNotes() {
    savedNotesList.innerHTML = '';

    if (savedNotes.length === 0) {
        savedNotesList.innerHTML = '<p style="text-align: center; color: #666;">No saved notes yet.</p>';
        return;
    }

    // Display notes in reverse order (newest first)
    savedNotes.slice().reverse().forEach(note => {
        const noteElement = document.createElement('div');
        noteElement.className = 'note-item';
        noteElement.innerHTML = `
                    <div class="note-header">
                        <span class="note-title">${note.title}</span>
                        <span class="note-date">${note.date}</span>
                    </div>
                    <div class="note-content">${note.content.substring(0, 100)}${note.content.length > 100 ? '...' : ''}</div>
                    <div class="note-actions">
                        <button class="note-action" onclick="viewNote(${note.id})">
                            <i>👁️</i> View
                        </button>
                        <button class="note-action" onclick="editNote(${note.id})">
                            <i>✏️</i> Edit
                        </button>
                        <button class="note-action" onclick="deleteNote(${note.id})">
                            <i>🗑️</i> Delete
                        </button>
                        <button class="note-action" onclick="downloadNoteAsTxt(${note.id})">
                            <i>📝</i> TXT
                        </button>
                        <button class="note-action" onclick="downloadNoteAsPdf(${note.id})">
                            <i>📄</i> PDF
                        </button>
                    </div>
                `;
        savedNotesList.appendChild(noteElement);
    });
}

function exportAllAsPdf() {
    if (savedNotes.length === 0) {
        alert('No notes to export.');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    let yPosition = 20;
    doc.setFontSize(20);
    doc.text('VoiceNote - Saved Notes', 20, yPosition);
    yPosition += 15;

    doc.setFontSize(12);
    savedNotes.forEach((note, index) => {
        // Add page if needed
        if (yPosition > 250) {
            doc.addPage();
            yPosition = 20;
        }

        doc.setFont(undefined, 'bold');
        doc.text(`${index + 1}. ${note.title} - ${note.date}`, 20, yPosition);
        yPosition += 7;

        doc.setFont(undefined, 'normal');
        const lines = doc.splitTextToSize(note.content, 170);
        doc.text(lines, 20, yPosition);
        yPosition += (lines.length * 7) + 10;
    });

    doc.save('VoiceNotes_Export.pdf');
}

function exportAllAsTxt() {
    if (savedNotes.length === 0) {
        alert('No notes to export.');
        return;
    }

    let textContent = 'VoiceNote - Saved Notes\n\n';
    savedNotes.forEach((note, index) => {
        textContent += `${index + 1}. ${note.title} - ${note.date}\n`;
        textContent += `${note.content}\n\n`;
    });

    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VoiceNotes_Export.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function showError(message) {
    // Remove any existing error messages
    const existingError = document.querySelector('.error-message');
    if (existingError) {
        existingError.remove();
    }

    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = message;

    // Insert after voice controls
    const voiceControls = document.querySelector('.voice-controls');
    voiceControls.parentNode.insertBefore(errorDiv, voiceControls.nextSibling);
}

// Global functions for note actions
window.viewNote = (id) => {
    const note = savedNotes.find(n => n.id === id);
    if (note) {
        alert(`Note: ${note.title}\n\n${note.content}`);
    }
};

window.editNote = (id) => {
    const note = savedNotes.find(n => n.id === id);
    if (note) {
        noteText.value = note.content;
        // Remove the note from saved notes (will be re-added if saved)
        savedNotes = savedNotes.filter(n => n.id !== id);
        localStorage.setItem('voiceNotes', JSON.stringify(savedNotes));
        displaySavedNotes();
        status.textContent = 'Note loaded for editing. Click "Save Note" to update.';
    }
};

window.deleteNote = (id) => {
    if (confirm('Are you sure you want to delete this note?')) {
        savedNotes = savedNotes.filter(n => n.id !== id);
        localStorage.setItem('voiceNotes', JSON.stringify(savedNotes));
        displaySavedNotes();
    }
};

window.downloadNoteAsTxt = (id) => {
    const note = savedNotes.find(n => n.id === id);
    if (note) {
        const textContent = `${note.title}\nCreated: ${note.date}\n\n${note.content}`;
        const blob = new Blob([textContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `VoiceNote_${note.title.replace(/\s+/g, '_')}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};

window.downloadNoteAsPdf = (id) => {
    const note = savedNotes.find(n => n.id === id);
    if (note) {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        doc.setFontSize(20);
        doc.text(note.title, 20, 20);

        doc.setFontSize(12);
        doc.text(`Created: ${note.date}`, 20, 35);

        const lines = doc.splitTextToSize(note.content, 170);
        doc.text(lines, 20, 50);

        doc.save(`VoiceNote_${note.title.replace(/\s+/g, '_')}.pdf`);
    }
};





const toggleBtn = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

toggleBtn.addEventListener('click', () => {
    navLinks.classList.toggle('show');
});





// Initialize the app when the page loads
document.addEventListener('DOMContentLoaded', init);