// =============================================
// SUARA.JS - TEXT TO SPEECH DASHBOARD
// =============================================

let voices = [];
let currentUtterance = null;

// Mengambil daftar voice
function loadVoices() {

    if (!('speechSynthesis' in window)) {
        console.error("Browser tidak mendukung Speech Synthesis");
        return;
    }

    voices = window.speechSynthesis.getVoices();

    console.log("Jumlah Voice:", voices.length);

    voices.forEach((voice, index) => {
        console.log(
            index,
            voice.name,
            voice.lang
        );
    });

    if (voices.length === 0) {
        console.warn("Belum ada voice TTS yang terdeteksi.");
    }
}

// Memuat daftar voice
if ('speechSynthesis' in window) {

    loadVoices();

    window.speechSynthesis.addEventListener(
        'voiceschanged',
        loadVoices
    );

}

// =============================================
// FUNGSI PEMANGGIL SUARA
// =============================================

function playSuara(text, preferredLang = "id-ID", gender = "") {

    if (!('speechSynthesis' in window)) {
        console.error("Speech Synthesis tidak didukung.");
        return;
    }

    if (!text || !String(text).trim()) {
        return;
    }

    const synth = window.speechSynthesis;

    // Hentikan suara sebelumnya
    synth.cancel();

    // Perbarui daftar voice
    loadVoices();

    const utterance = new SpeechSynthesisUtterance(String(text));

    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    utterance.lang = preferredLang;

    // Cari voice berdasarkan bahasa
    let selectedVoice = voices.find(
        v => v.lang.toLowerCase() === preferredLang.toLowerCase()
    );

    // Cari berdasarkan gender jika tersedia
    if (gender) {

        const genderVoice = voices.find(v =>
            v.lang.toLowerCase() === preferredLang.toLowerCase() &&
            v.name.toLowerCase().includes(gender.toLowerCase())
        );

        if (genderVoice) {
            selectedVoice = genderVoice;
        }
    }

    // Fallback bahasa Indonesia
    if (!selectedVoice) {
        selectedVoice = voices.find(
            v => v.lang.toLowerCase().startsWith("id")
        );
    }

    // Fallback voice pertama
    if (!selectedVoice && voices.length > 0) {
        selectedVoice = voices[0];
    }

    if (selectedVoice) {

        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;

    } else {

        console.warn(
            "Tidak ada voice tersedia. Mencoba voice default browser."
        );

    }

    // Event suara mulai
    utterance.onstart = function () {
        console.log("Suara mulai diputar:", text);
    };

    // Event suara selesai
    utterance.onend = function () {
        console.log("Suara selesai.");
        currentUtterance = null;
    };

    // Event kesalahan
    utterance.onerror = function (event) {
        console.error("TTS Error:", event.error);
        currentUtterance = null;
    };

    // Simpan referensi suara aktif
    currentUtterance = utterance;

    console.log(
        "Memutar:",
        text,
        "Voice:",
        selectedVoice ? selectedVoice.name : "Default"
    );

    synth.speak(utterance);
}