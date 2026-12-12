/* =====================================================
AL-QURAN WEB APP
JAVASCRIPT — PHASE 1 OF 2
===================================================== */

"use strict";

/* API CONFIGURATION */

const API = "https://api.alquran.cloud/v1";
const PRAYER_API = "https://api.aladhan.com/v1";

const $ = id => document.getElementById(id);

let allSurahs = [];
let currentSurah = null;
let currentTranslation = localStorage.getItem("alquran-translation") || "en.sahih";
let currentReciter = localStorage.getItem("alquran-reciter") || "ar.alafasy";
let hausaEdition = localStorage.getItem("alquran-hausa-edition") || "";
let currentAudioAyahs = [];
let currentAudioIndex = 0;
let database = null;

/* GENERAL HELPERS */

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function setText(id, value) {
const element = $(id);

if (element) {
    element.textContent = value;
}

}

function showToast(message) {
const toast = $("toast");

if (!toast) {
    console.log(message);
    return;
}

toast.textContent = message;
toast.classList.add("show");

clearTimeout(showToast.timer);

showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
}, 3000);

}

function readStorage(key, fallback = null) {
try {
const value = localStorage.getItem(key);
return value ? JSON.parse(value) : fallback;
} catch (error) {
return fallback;
}
}

async function fetchData(url) {
const response = await fetch(url);

if (!response.ok) {
    throw new Error("Unable to connect to the Quran service.");
}

const result = await response.json();

if (result.code && result.code !== 200) {
    throw new Error(result.status || "Request failed.");
}

return result.data;

}

/* OFFLINE DATABASE */

function initializeDatabase() {
return new Promise((resolve, reject) => {
if (!window.indexedDB) {
reject(new Error("Offline storage is unavailable."));
return;
}

    const request = indexedDB.open("AlQuranDatabase", 1);

    request.onupgradeneeded = event => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains("quran")) {
            db.createObjectStore("quran", {
                keyPath: "id"
            });
        }
    };

    request.onsuccess = () => {
        database = request.result;
        resolve(database);
    };

    request.onerror = () => {
        reject(request.error);
    };
});

}

function saveOffline(id, value) {
return new Promise((resolve, reject) => {
if (!database) {
resolve(false);
return;
}

    const transaction = database.transaction(
        "quran",
        "readwrite"
    );

    transaction.objectStore("quran").put({
        id,
        value
    });

    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error);
});

}

function getOffline(id) {
return new Promise((resolve, reject) => {
if (!database) {
resolve(null);
return;
}

    const transaction = database.transaction(
        "quran",
        "readonly"
    );

    const request = transaction
        .objectStore("quran")
        .get(id);

    request.onsuccess = () => {
        resolve(request.result ? request.result.value : null);
    };

    request.onerror = () => reject(request.error);
});

}

/* APPLICATION STARTUP */

async function initializeApp() {
initializeTheme();
initializeNavigation();
initializeSearch();
initializeFilters();
initializeTranslation();
initializeAudio();
initializeBookmarks();
initializeTasbih();
initializePrayerTimes();
initializeQibla();
initializeDailyAyah();

setText("currentYear", new Date().getFullYear());

try {
    await initializeDatabase();
} catch (error) {
    console.warn("Offline storage:", error.message);
}

updateLastRead();
restorePrayerTimes();

await loadSurahs();

registerServiceWorker();

}

function registerServiceWorker() {
if (
"serviceWorker" in navigator &&
location.protocol !== "file:"
) {
navigator.serviceWorker.register("./service-worker.js")
.then(() => {
console.log("Offline service worker registered.");
})
.catch(error => {
console.warn("Service worker:", error);
});
}
}

/* LOAD SURAH LIST */

async function loadSurahs() {
const container = $("surahList");

if (container) {
    container.innerHTML = '<div class="loading">Loading Surahs...</div>';
}

try {
    const cached = await getOffline("surah-list");

    if (cached) {
        allSurahs = cached;
        displaySurahs();
    }

    if (!navigator.onLine) {
        if (!allSurahs.length) {
            throw new Error("Connect to the internet to load the Quran.");
        }

        return;
    }

    const data = await fetchData(`${API}/surah`);

    allSurahs = data;

    await saveOffline("surah-list", data);

    displaySurahs();

    loadHausaEdition();

} catch (error) {
    if (container && !allSurahs.length) {
        container.innerHTML =
            `<div class="empty-state">${escapeHTML(error.message)}</div>`;
    }
}

}

/* HAUSA TRANSLATION */

async function loadHausaEdition() {
const option = document.querySelector(
'#translationSelect option[value="ha"]'
);

if (!option) return;

try {
    const editions = await fetchData(
        `${API}/edition?format=text&language=ha&type=translation`
    );

    if (Array.isArray(editions) && editions.length > 0) {
        hausaEdition = editions[0].identifier;

        localStorage.setItem(
            "alquran-hausa-edition",
            hausaEdition
        );

        option.disabled = false;
        option.textContent = "Hausa";

    } else {
        option.disabled = true;
    }

} catch (error) {
    console.warn("Hausa translation unavailable:", error);
    option.disabled = !hausaEdition;
}

}

/* SURAH SEARCH AND FILTER */

function initializeSearch() {
const search = $("searchInput");

if (search) {
    search.addEventListener("input", displaySurahs);
}

}

function initializeFilters() {
document.querySelectorAll(".filter-btn").forEach(button => {
button.addEventListener("click", () => {
document.querySelectorAll(".filter-btn").forEach(item => {
item.classList.remove("active");
});

        button.classList.add("active");

        displaySurahs(button.dataset.filter || "all");
    });
});

}

function displaySurahs(filter = null) {
const container = $("surahList");

if (!container) return;

const search = $("searchInput");
const query = search ? search.value.trim().toLowerCase() : "";

const activeButton = document.querySelector(".filter-btn.active");

const selectedFilter = filter ||
    (activeButton ? activeButton.dataset.filter : "all") ||
    "all";

const bookmarks = readStorage("alquran-bookmarks", []);

const results = allSurahs.filter(surah => {
    const matchesSearch =
        String(surah.number).includes(query) ||
        surah.englishName.toLowerCase().includes(query) ||
        surah.englishNameTranslation.toLowerCase().includes(query) ||
        surah.name.includes(query);

    const matchesFilter =
        selectedFilter === "all" ||
        (
            selectedFilter === "Meccan" &&
            surah.revelationType === "Meccan"
        ) ||
        (
            selectedFilter === "Medinan" &&
            surah.revelationType === "Medinan"
        ) ||
        (
            selectedFilter === "bookmarks" &&
            bookmarks.some(item => item.surah === surah.number)
        );

    return matchesSearch && matchesFilter;
});

if (!results.length) {
    container.innerHTML =
        '<div class="empty-state">No Surahs found.</div>';
    return;
}

container.innerHTML = results.map(surah => `
    <div class="surah-card" data-number="${surah.number}">
        <div class="surah-number">${surah.number}</div>

        <div class="surah-details">
            <h3>${escapeHTML(surah.englishName)}</h3>
            <p>${escapeHTML(surah.englishNameTranslation)} · ${surah.numberOfAyahs} Ayahs</p>
        </div>

        <div class="surah-arabic">${escapeHTML(surah.name)}</div>
    </div>
`).join("");

container.querySelectorAll(".surah-card").forEach(card => {
    card.addEventListener("click", () => {
        openSurah(Number(card.dataset.number));
    });
});

}

/* OPEN SURAH */

async function openSurah(number) {
const surah = allSurahs.find(item => item.number === number);

if (!surah) {
    showToast("Surah not found.");
    return;
}

currentSurah = number;

setText(
    "readerSurahName",
    `${surah.englishName} - ${surah.name}`
);

setText(
    "readerSurahInfo",
    `${surah.revelationType} · ${surah.numberOfAyahs} Ayahs`
);

setText("readerMessage", "Loading Quran verses...");

const reader = $("reader");
const surahSection = document.querySelector(".surahs-section");

if (surahSection) {
    surahSection.style.display = "none";
}

if (reader) {
    reader.style.display = "block";
    reader.scrollIntoView({ behavior: "smooth" });
}

stopAudio();

await loadSurahContent(number);

saveLastRead(number, 1);

}

/* LOAD QURAN AND TRANSLATION */

async function loadSurahContent(number) {
const edition = currentTranslation === "ha"
? hausaEdition
: currentTranslation;

if (!edition) {
    setText("readerMessage", "The selected translation is unavailable.");
    return;
}

const cacheKey = `surah-${number}-${edition}`;

try {
    const cached = await getOffline(cacheKey);

    if (cached) {
        displayVerses(cached.arabic, cached.translation);
        setText("readerMessage", "Showing saved Quran content.");
    }

    if (!navigator.onLine) {
        if (!cached) {
            setText(
                "readerMessage",
                "This Surah has not been saved offline yet."
            );
        }

        return;
    }

    const data = await fetchData(
        `${API}/surah/${number}/editions/quran-uthmani,${edition}`
    );

    if (!data || data.length < 2) {
        throw new Error("Quran content could not be loaded.");
    }

    await saveOffline(cacheKey, {
        arabic: data[0].ayahs,
        translation: data[1].ayahs
    });

    displayVerses(data[0].ayahs, data[1].ayahs);

    setText("readerMessage", "Surah loaded successfully.");

} catch (error) {
    if (!navigator.onLine) {
        setText("readerMessage", "Unable to load this saved Surah.");
    } else {
        setText("readerMessage", error.message);
    }
}

}

/* DISPLAY VERSES */

function displayVerses(arabicAyahs, translatedAyahs) {
const container = $("versesContainer");

if (!container) return;

container.innerHTML = arabicAyahs.map((ayah, index) => {
    const translated = translatedAyahs[index];

    return `
        <article class="verse-card-reader" id="ayah-${ayah.numberInSurah}">

            <div class="verse-top">

                <span class="verse-number">
                    ${ayah.numberInSurah}
                </span>

                <div class="verse-actions">

                    <button
                        class="bookmark-ayah"
                        data-surah="${currentSurah}"
                        data-ayah="${ayah.numberInSurah}"
                    >
                        🔖 Save
                    </button>

                    <button
                        class="share-ayah"
                        data-surah="${currentSurah}"
                        data-ayah="${ayah.numberInSurah}"
                    >
                        ↗ Share
                    </button>

                </div>

            </div>

            <p class="arabic-text" dir="rtl">
                ${escapeHTML(ayah.text)}
            </p>

            <p class="translation-text">
                ${escapeHTML(translated ? translated.text : "")}
            </p>

        </article>
    `;
}).join("");

container.querySelectorAll(".bookmark-ayah").forEach(button => {
    button.addEventListener("click", () => {
        bookmarkAyah(
            Number(button.dataset.surah),
            Number(button.dataset.ayah)
        );
    });
});

container.querySelectorAll(".share-ayah").forEach(button => {
    button.addEventListener("click", () => {
        shareAyah(
            Number(button.dataset.surah),
            Number(button.dataset.ayah)
        );
    });
});

restoreReadingPosition();

}

/* TRANSLATION SELECTOR */

function initializeTranslation() {
const selector = $("translationSelect");

if (!selector) return;

selector.value = currentTranslation;

selector.addEventListener("change", event => {
    currentTranslation = event.target.value;

    localStorage.setItem(
        "alquran-translation",
        currentTranslation
    );

    if (currentSurah) {
        loadSurahContent(currentSurah);
    }
});

}

/* DOWNLOAD SURAH FOR OFFLINE READING */

async function downloadCurrentSurah() {
if (!currentSurah) {
showToast("Open a Surah first.");
return;
}

if (!navigator.onLine) {
    showToast("Internet connection is required.");
    return;
}

const edition = currentTranslation === "ha"
    ? hausaEdition
    : currentTranslation;

if (!edition) {
    showToast("Translation is unavailable.");
    return;
}

try {
    setText("readerMessage", "Downloading Surah...");

    const data = await fetchData(
        `${API}/surah/${currentSurah}/editions/quran-uthmani,${edition}`
    );

    await saveOffline(
        `surah-${currentSurah}-${edition}`,
        {
            arabic: data[0].ayahs,
            translation: data[1].ayahs
        }
    );

    setText("readerMessage", "Surah saved for offline reading.");
    showToast("Download completed.");

} catch (error) {
    showToast(error.message);
}

}

if ($("downloadSurah")) {
$("downloadSurah").addEventListener(
"click",
downloadCurrentSurah
);
}

/* READER NAVIGATION */

if ($("backButton")) {
$("backButton").addEventListener("click", () => {
stopAudio();

    const reader = $("reader");
    const surahSection = document.querySelector(".surahs-section");

    if (reader) {
        reader.style.display = "none";
    }

    if (surahSection) {
        surahSection.style.display = "block";
        surahSection.scrollIntoView({ behavior: "smooth" });
    }
});

}

if ($("previousSurah")) {
$("previousSurah").addEventListener("click", () => {
if (currentSurah && currentSurah > 1) {
openSurah(currentSurah - 1);
}
});
}

if ($("nextSurah")) {
$("nextSurah").addEventListener("click", () => {
if (currentSurah && currentSurah < 114) {
openSurah(currentSurah + 1);
}
});
}

/* END OF PHASE 1
PASTE PHASE 2 DIRECTLY BELOW.
*/
/* =====================================================
AL-QURAN WEB APP
JAVASCRIPT — PHASE 2 OF 2
===================================================== */

/* AUDIO RECITATION */

function initializeAudio() {
const selector = $("reciterSelect");
const audio = $("quranAudio");

if (selector) {
    selector.value = currentReciter;

    selector.addEventListener("change", event => {
        currentReciter = event.target.value;

        localStorage.setItem(
            "alquran-reciter",
            currentReciter
        );

        if (currentSurah) {
            loadAudio();
        }
    });
}

if (audio) {
    audio.addEventListener("ended", () => {
        currentAudioIndex++;

        if (currentAudioIndex < currentAudioAyahs.length) {
            playCurrentAudioAyah();
        } else {
            setText("audioStatus", "Recitation completed.");
            updatePlayButton(false);
        }
    });

    audio.addEventListener("timeupdate", updateAudioProgress);

    audio.addEventListener("loadedmetadata", () => {
        setText("duration", formatTime(audio.duration));
    });

    audio.addEventListener("play", () => {
        updatePlayButton(true);
    });

    audio.addEventListener("pause", () => {
        updatePlayButton(false);
    });
}

if ($("playButton")) {
    $("playButton").addEventListener("click", toggleAudio);
}

if ($("audioProgress")) {
    $("audioProgress").addEventListener("input", event => {
        const player = $("quranAudio");

        if (player && player.duration) {
            player.currentTime =
                (Number(event.target.value) / 100) * player.duration;
        }
    });
}

}

async function loadAudio() {
const audio = $("quranAudio");

if (!audio || !currentSurah) return;

if (!navigator.onLine) {
    showToast("Internet is required for audio recitation.");
    return;
}

try {
    setText("audioStatus", "Loading recitation...");

    const data = await fetchData(
        `${API}/surah/${currentSurah}/${currentReciter}`
    );

    currentAudioAyahs = data.ayahs || [];
    currentAudioIndex = 0;

    if (!currentAudioAyahs.length) {
        throw new Error("Audio is unavailable.");
    }

    playCurrentAudioAyah();

} catch (error) {
    setText("audioStatus", error.message);
    showToast(error.message);
}

}

function playCurrentAudioAyah() {
const audio = $("quranAudio");

if (!audio || !currentAudioAyahs.length) return;

const ayah = currentAudioAyahs[currentAudioIndex];

if (!ayah || !ayah.audio) {
    setText("audioStatus", "Audio is unavailable.");
    return;
}

audio.src = ayah.audio;

audio.play().catch(() => {
    setText("audioStatus", "Tap Play to start recitation.");
});

setText(
    "audioStatus",
    `Playing Ayah ${ayah.numberInSurah || currentAudioIndex + 1}`
);

}

function toggleAudio() {
const audio = $("quranAudio");

if (!audio) return;

if (!currentSurah) {
    showToast("Open a Surah first.");
    return;
}

if (audio.src && !audio.paused) {
    audio.pause();
    return;
}

if (audio.src && audio.paused) {
    audio.play().catch(() => {
        showToast("Unable to play audio.");
    });

    return;
}

loadAudio();

}

function stopAudio() {
const audio = $("quranAudio");

if (!audio) return;

audio.pause();
audio.removeAttribute("src");
audio.load();

currentAudioAyahs = [];
currentAudioIndex = 0;

updatePlayButton(false);

}

function updatePlayButton(playing) {
const button = $("playButton");

if (button) {
    button.textContent = playing ? "⏸ Pause" : "▶ Play";
}

}

function updateAudioProgress() {
const audio = $("quranAudio");
const progress = $("audioProgress");

if (!audio || !audio.duration) return;

if (progress) {
    progress.value = (
        audio.currentTime / audio.duration
    ) * 100;
}

setText("currentTime", formatTime(audio.currentTime));

}

function formatTime(seconds) {
if (!Number.isFinite(seconds)) return "0:00";

const minutes = Math.floor(seconds / 60);
const remaining = Math.floor(seconds % 60);

return `${minutes}:${String(remaining).padStart(2, "0")}`;

}

/* BOOKMARKS */

function getBookmarks() {
return readStorage("alquran-bookmarks", []);
}

function saveBookmarks(bookmarks) {
localStorage.setItem(
"alquran-bookmarks",
JSON.stringify(bookmarks)
);
}

function bookmarkAyah(surah, ayah) {
const bookmarks = getBookmarks();

const exists = bookmarks.some(item => {
    return item.surah === surah && item.ayah === ayah;
});

if (exists) {
    showToast("This Ayah is already saved.");
    return;
}

bookmarks.push({
    surah,
    ayah
});

saveBookmarks(bookmarks);

showToast("Ayah bookmarked successfully.");

}

function initializeBookmarks() {
if ($("viewBookmarks")) {
$("viewBookmarks").addEventListener(
"click",
displayBookmarks
);
}
}

function displayBookmarks() {
const container = $("bookmarkResults");

if (!container) return;

const bookmarks = getBookmarks();

if (!bookmarks.length) {
    container.innerHTML = "<p>You have no saved Ayahs yet.</p>";
    return;
}

container.innerHTML = bookmarks.map(item => {
    const surah = allSurahs.find(
        entry => entry.number === item.surah
    );

    return `
        <div class="bookmark-item">

            <strong>
                ${escapeHTML(surah ? surah.englishName : "Surah")}
            </strong>

            <p>Ayah ${item.ayah}</p>

            <button
                class="open-bookmark"
                data-surah="${item.surah}"
                data-ayah="${item.ayah}"
            >
                Read
            </button>

            <button
                class="remove-bookmark"
                data-surah="${item.surah}"
                data-ayah="${item.ayah}"
            >
                Remove
            </button>

        </div>
    `;
}).join("");

container.querySelectorAll(".open-bookmark").forEach(button => {
    button.addEventListener("click", async () => {
        const surah = Number(button.dataset.surah);
        const ayah = Number(button.dataset.ayah);

        await openSurah(surah);

        setTimeout(() => {
            const target = $(`ayah-${ayah}`);

            if (target) {
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "center"
                });
            }
        }, 500);
    });
});

container.querySelectorAll(".remove-bookmark").forEach(button => {
    button.addEventListener("click", () => {
        const surah = Number(button.dataset.surah);
        const ayah = Number(button.dataset.ayah);

        const updated = getBookmarks().filter(item => {
            return !(item.surah === surah && item.ayah === ayah);
        });

        saveBookmarks(updated);

        displayBookmarks();
        displaySurahs();

        showToast("Bookmark removed.");
    });
});

}

/* SHARE AYAH */

async function shareAyah(surahNumber, ayahNumber) {
const surah = allSurahs.find(
item => item.number === surahNumber
);

const edition = currentTranslation === "ha"
    ? hausaEdition
    : currentTranslation;

let arabic = "";
let translation = "";

try {
    const cached = await getOffline(
        `surah-${surahNumber}-${edition}`
    );

    if (cached) {
        arabic = cached.arabic[ayahNumber - 1]?.text || "";

        translation =
            cached.translation[ayahNumber - 1]?.text || "";
    }

    const message = [
        `${surah ? surah.englishName : "Quran"} - Ayah ${ayahNumber}`,
        arabic,
        translation,
        "Shared from Al-Quran App"
    ].filter(Boolean).join("\n\n");

    if (navigator.share) {
        await navigator.share({
            title: "Quran Ayah",
            text: message
        });
    } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        showToast("Ayah copied.");
    } else {
        showToast("Sharing is unavailable.");
    }

} catch (error) {
    if (error.name !== "AbortError") {
        showToast("Unable to share this Ayah.");
    }
}

}

/* READING PROGRESS */

function saveLastRead(surah, ayah) {
localStorage.setItem(
"alquran-last-read",
JSON.stringify({
surah,
ayah,
date: new Date().toISOString()
})
);

updateLastRead();

}

function updateLastRead() {
const progress = readStorage("alquran-last-read");

if (!progress) {
    setText(
        "lastReadText",
        "You haven't started reading yet."
    );
    return;
}

const surah = allSurahs.find(
    item => item.number === progress.surah
);

setText(
    "lastReadText",
    `${surah ? surah.englishName : "Surah"} · Ayah ${progress.ayah}`
);

}

function restoreReadingPosition() {
const progress = readStorage("alquran-last-read");

if (!progress || progress.surah !== currentSurah) return;

setTimeout(() => {
    const target = $(`ayah-${progress.ayah}`);

    if (target) {
        target.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }
}, 300);

}

if ($("continueButton")) {
$("continueButton").addEventListener("click", async () => {
const progress = readStorage("alquran-last-read");

    if (!progress) {
        showToast("You have no reading progress yet.");
        return;
    }

    await openSurah(progress.surah);

    setTimeout(() => {
        const target = $(`ayah-${progress.ayah}`);

        if (target) {
            target.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        }
    }, 500);
});

}

/* DAILY AYAH */

async function loadDailyAyah() {
const today = new Date().toDateString();

const saved = readStorage("alquran-daily-ayah");

if (saved && saved.date === today) {
    displayDailyAyah(saved.data);
    return;
}

if (!navigator.onLine) {
    setText(
        "dailyArabic",
        "Connect to the internet to load today's Ayah."
    );
    return;
}

try {
    const randomNumber = Math.floor(Math.random() * 6236) + 1;

    const data = await fetchData(
        `${API}/ayah/${randomNumber}/editions/quran-uthmani,en.sahih`
    );

    const daily = {
        arabic: data[0].text,
        translation: data[1].text,
        surah: data[0].surah.englishName,
        number: data[0].numberInSurah
    };

    localStorage.setItem(
        "alquran-daily-ayah",
        JSON.stringify({
            date: today,
            data: daily
        })
    );

    displayDailyAyah(daily);

} catch (error) {
    setText(
        "dailyArabic",
        "Today's Ayah could not be loaded."
    );
}

}

function displayDailyAyah(data) {
setText("dailyArabic", data.arabic);
setText("dailyTranslation", data.translation);

setText(
    "dailyReference",
    `${data.surah} · Ayah ${data.number}`
);

}

function initializeDailyAyah() {
if ($("dailyShare")) {
$("dailyShare").addEventListener("click", async () => {
const saved = readStorage("alquran-daily-ayah");

        if (!saved || !saved.data) return;

        const data = saved.data;

        const message = [
            data.arabic,
            data.translation,
            `${data.surah} · Ayah ${data.number}`
        ].join("\n\n");

        try {
            if (navigator.share) {
                await navigator.share({
                    title: "Daily Ayah",
                    text: message
                });
            } else if (navigator.clipboard) {
                await navigator.clipboard.writeText(message);
                showToast("Daily Ayah copied.");
            }
        } catch (error) {
            if (error.name !== "AbortError") {
                showToast("Unable to share.");
            }
        }
    });
}

loadDailyAyah();

}

/* TASBIH COUNTER */

function initializeTasbih() {
let count = Number(
localStorage.getItem("alquran-tasbih") || 0
);

function updateCount() {
    setText("tasbihCount", count);

    localStorage.setItem(
        "alquran-tasbih",
        String(count)
    );
}

updateCount();

if ($("tasbihAdd")) {
    $("tasbihAdd").addEventListener("click", () => {
        count++;
        updateCount();
    });
}

if ($("tasbihReset")) {
    $("tasbihReset").addEventListener("click", () => {
        count = 0;
        updateCount();
        showToast("Tasbih counter reset.");
    });
}

}

/* PRAYER TIMES */

function initializePrayerTimes() {
if ($("getPrayerTimes")) {
$("getPrayerTimes").addEventListener(
"click",
getPrayerTimes
);
}
}

async function getPrayerTimes() {
if (!navigator.geolocation) {
showToast("Location is not supported.");
return;
}

setText("prayerLocation", "Getting your location...");

navigator.geolocation.getCurrentPosition(
    async position => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
            const now = new Date();

            const date =
                `${String(now.getDate()).padStart(2, "0")}-` +
                `${String(now.getMonth() + 1).padStart(2, "0")}-` +
                now.getFullYear();

            const data = await fetchData(
                `${PRAYER_API}/timings/${date}?latitude=${latitude}&longitude=${longitude}&method=3`
            );

            const saved = {
                date: now.toDateString(),
                timezone: data.meta.timezone,
                timings: data.timings
            };

            localStorage.setItem(
                "alquran-prayer-times",
                JSON.stringify(saved)
            );

            displayPrayerTimes(saved);

        } catch (error) {
            setText("prayerLocation", error.message);
        }
    },

    () => {
        setText(
            "prayerLocation",
            "Please allow location permission."
        );
    },

    {
        enableHighAccuracy: true,
        timeout: 15000
    }
);

}

function displayPrayerTimes(saved) {
setText(
"prayerLocation",
saved.timezone || "Your location"
);

const prayers = [
    ["Fajr", saved.timings.Fajr],
    ["Sunrise", saved.timings.Sunrise],
    ["Dhuhr", saved.timings.Dhuhr],
    ["Asr", saved.timings.Asr],
    ["Maghrib", saved.timings.Maghrib],
    ["Isha", saved.timings.Isha]
];

const container = $("prayerResults");

if (!container) return;

container.innerHTML = prayers.map(([name, time]) => `
    <div class="prayer-time">
        <span>${name}</span>
        <strong>${escapeHTML(time)}</strong>
    </div>
`).join("");

}

function restorePrayerTimes() {
const saved = readStorage("alquran-prayer-times");

if (!saved) return;

if (saved.date !== new Date().toDateString()) return;

displayPrayerTimes(saved);

}

/* QIBLA DIRECTION */

function initializeQibla() {
if ($("getQibla")) {
$("getQibla").addEventListener("click", getQibla);
}
}

function getQibla() {
if (!navigator.geolocation) {
showToast("Location is not supported.");
return;
}

setText("qiblaLocation", "Getting your location...");

navigator.geolocation.getCurrentPosition(
    position => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const bearing = calculateQibla(latitude, longitude);

        setText(
            "qiblaLocation",
            "Calculated direction from your location"
        );

        setText(
            "qiblaResult",
            `${bearing.toFixed(1)}° from North`
        );

        const arrow = document.querySelector(".compass-arrow");

        if (arrow) {
            arrow.style.transform = `rotate(${bearing}deg)`;
        }
    },

    () => {
        setText(
            "qiblaLocation",
            "Please allow location permission."
        );
    }
);

}

function calculateQibla(latitude, longitude) {
const kaabaLatitude = 21.4225;
const kaabaLongitude = 39.8262;

const radians = degrees => degrees * Math.PI / 180;
const degrees = value => value * 180 / Math.PI;

const lat1 = radians(latitude);
const lat2 = radians(kaabaLatitude);

const difference = radians(
    kaabaLongitude - longitude
);

const y = Math.sin(difference);

const x =
    Math.cos(lat1) * Math.tan(lat2) -
    Math.sin(lat1) * Math.cos(difference);

return (degrees(Math.atan2(y, x)) + 360) % 360;

}

/* DARK MODE */

function initializeTheme() {
const savedTheme =
localStorage.getItem("alquran-theme") || "light";

document.body.classList.toggle(
    "dark-mode",
    savedTheme === "dark"
);

updateThemeButton();

if ($("themeToggle")) {
    $("themeToggle").addEventListener("click", () => {
        const dark = document.body.classList.toggle("dark-mode");

        localStorage.setItem(
            "alquran-theme",
            dark ? "dark" : "light"
        );

        updateThemeButton();
    });
}

}

function updateThemeButton() {
const button = $("themeToggle");

if (!button) return;

button.textContent =
    document.body.classList.contains("dark-mode")
        ? "☀️"
        : "🌙";

}

/* MOBILE NAVIGATION */

function initializeNavigation() {
const menuButton = $("menuToggle");
const menu = $("navMenu");

if (!menuButton || !menu) return;

menuButton.addEventListener("click", () => {
    menu.classList.toggle("active");
});

menu.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
        menu.classList.remove("active");
    });
});

}

/* ONLINE AND OFFLINE EVENTS */

window.addEventListener("online", () => {
showToast("Internet connection restored.");
});

window.addEventListener("offline", () => {
showToast("You are offline. Saved Surahs remain available.");
});

/* START APPLICATION */

if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", initializeApp);
} else {
initializeApp();
}

/* END OF AL-QURAN JAVASCRIPT */