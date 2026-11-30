document.addEventListener('DOMContentLoaded', function() {

    // Lock scroll on start
    document.body.style.overflow = 'hidden';

    // --- Birthday Lock ---
    // The surprise stays locked until this moment (her phone's own time).
    // Months count from 0, so 11 = December: 1 December 2026, 12:00 am.
    const BIRTHDAY_UNLOCK = new Date(2026, 11, 1, 0, 0, 0);
    // Add ?preview to the address (e.g. index.html?preview) to skip the lock while testing.
    const skipLock = new URLSearchParams(window.location.search).has('preview');

    const lockScreen = document.getElementById('lock-screen');
    const introContent = document.getElementById('intro-content');
    const lockParts = {
        days: document.getElementById('lock-days'),
        hours: document.getElementById('lock-hours'),
        minutes: document.getElementById('lock-minutes'),
        seconds: document.getElementById('lock-seconds'),
    };
    let lockTimer = null;

    function unlockSurprise(animate) {
        clearInterval(lockTimer);
        lockScreen.classList.add('hidden');
        introContent.classList.remove('hidden');
        if (animate) introContent.classList.add('just-unlocked');
    }

    function updateLock() {
        const msLeft = BIRTHDAY_UNLOCK.getTime() - Date.now();
        if (msLeft <= 0) {
            unlockSurprise(true); // it's midnight: open up right away, no refresh needed
            return;
        }
        const totalSeconds = Math.floor(msLeft / 1000);
        const pad = n => String(n).padStart(2, '0');
        lockParts.days.textContent = pad(Math.floor(totalSeconds / 86400));
        lockParts.hours.textContent = pad(Math.floor(totalSeconds / 3600) % 24);
        lockParts.minutes.textContent = pad(Math.floor(totalSeconds / 60) % 60);
        lockParts.seconds.textContent = pad(totalSeconds % 60);
    }

    if (!skipLock && Date.now() < BIRTHDAY_UNLOCK.getTime()) {
        introContent.classList.add('hidden');
        lockScreen.classList.remove('hidden');
        updateLock();
        lockTimer = setInterval(updateLock, 1000);
    }

    // --- Live Age Counter ---
    const birthDate = new Date('2006-12-01T00:00:00');
    const countdownElement = document.getElementById('countdown');

    function updateAge() {
        const now = new Date();

        let years = now.getFullYear() - birthDate.getFullYear();
        let months = now.getMonth() - birthDate.getMonth();
        let days = now.getDate() - birthDate.getDate();
        let hours = now.getHours() - birthDate.getHours();
        let minutes = now.getMinutes() - birthDate.getMinutes();
        let seconds = now.getSeconds() - birthDate.getSeconds();

        if (seconds < 0) { seconds += 60; minutes--; }
        if (minutes < 0) { minutes += 60; hours--; }
        if (hours < 0) { hours += 24; days--; }
        if (days < 0) {
            const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
            days += prevMonth.getDate();
            months--;
        }
        if (months < 0) { months += 12; years--; }

        countdownElement.innerHTML = `${years}y ${months}m ${days}d <br> ${hours}h ${minutes}m ${seconds}s`;
    }
    setInterval(updateAge, 1000);
    updateAge();

    // --- Initialize AOS (Animate on Scroll) ---
    AOS.init({
        duration: 800,
        once: true,
    });

    // --- Y.V.A. Collection: photos the visitor adds, saved in localStorage ---
    const gallery = document.getElementById('lightgallery');
    const addTile = document.getElementById('yva-add');
    const photoInput = document.getElementById('yva-input');
    const galleryMessage = document.getElementById('yva-message');
    const PHOTOS_KEY = 'yva-photos';
    const MAX_PHOTO_SIZE = 1280; // longest side in pixels, keeps photos small enough for localStorage

    // Only the photo links open in the lightbox, not the "Add photos" tile
    const lightbox = lightGallery(gallery, {
        selector: '.gallery-item',
        speed: 500,
        download: false
    });

    function loadPhotos() {
        try {
            const saved = JSON.parse(localStorage.getItem(PHOTOS_KEY));
            return Array.isArray(saved) ? saved : [];
        } catch (e) {
            return [];
        }
    }

    function savePhotos(list) {
        try {
            localStorage.setItem(PHOTOS_KEY, JSON.stringify(list));
            return true;
        } catch (e) {
            return false; // storage full or blocked (e.g. private window)
        }
    }

    let photos = loadPhotos();

    function showGalleryMessage(text) {
        galleryMessage.textContent = text;
    }

    function renderPhotos() {
        gallery.querySelectorAll('.yva-item').forEach(item => item.remove());
        photos.forEach((photo, index) => {
            const item = document.createElement('div');
            item.className = 'yva-item';

            const link = document.createElement('a');
            link.className = 'gallery-item';
            link.href = photo.src;

            const img = document.createElement('img');
            img.src = photo.src;
            img.alt = photo.name || 'Memory ' + (index + 1);
            link.appendChild(img);

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'yva-remove';
            remove.setAttribute('aria-label', 'Remove photo');
            remove.title = 'Remove photo';
            remove.textContent = '×';
            remove.addEventListener('click', () => {
                if (!confirm('Remove this photo?')) return;
                photos = photos.filter(p => p.id !== photo.id);
                savePhotos(photos);
                renderPhotos();
                showGalleryMessage('');
            });

            item.append(link, remove);
            gallery.insertBefore(item, addTile);
        });
        lightbox.refresh();
    }

    // Shrinks a photo and turns it into text (a data URL) that localStorage can hold
    function resizePhoto(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, MAX_PHOTO_SIZE / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#fff'; // white behind transparent PNGs
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('Not a readable image'));
            };
            img.src = url;
        });
    }

    async function addPhotos(files) {
        const images = Array.from(files).filter(f => f.type.startsWith('image/'));
        if (images.length === 0) return;

        let added = 0, failed = 0, full = false;
        showGalleryMessage('Adding photos…');
        for (const file of images) {
            let src;
            try {
                src = await resizePhoto(file);
            } catch (e) {
                failed++;
                continue;
            }
            const photo = {
                id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
                name: file.name.replace(/\.[^.]+$/, ''),
                src
            };
            photos.push(photo);
            if (!savePhotos(photos)) {
                photos.pop(); // didn't fit: undo
                full = true;
                break;
            }
            added++;
        }
        renderPhotos();

        const notes = [];
        if (added) notes.push(`Added ${added} photo${added > 1 ? 's' : ''}.`);
        if (failed) notes.push(`${failed} file${failed > 1 ? 's' : ''} couldn't be read.`);
        if (full) notes.push('Storage is full: remove some photos to add more.');
        showGalleryMessage(notes.join(' '));
    }

    photoInput.addEventListener('change', () => {
        addPhotos(photoInput.files);
        photoInput.value = ''; // allow picking the same file again
    });

    // Drag and drop photos onto the "Add photos" tile
    ['dragenter', 'dragover'].forEach(type => addTile.addEventListener(type, e => {
        e.preventDefault();
        addTile.classList.add('is-dragging');
    }));
    ['dragleave', 'drop'].forEach(type => addTile.addEventListener(type, () => {
        addTile.classList.remove('is-dragging');
    }));
    addTile.addEventListener('drop', e => {
        e.preventDefault();
        addPhotos(e.dataTransfer.files);
    });

    renderPhotos();

    // --- Hall of Fame Scroller ---
    const scroller = document.getElementById('hall-of-fame-scroller');
    const scrollLeftBtn = document.getElementById('scroll-left-btn');
    const scrollRightBtn = document.getElementById('scroll-right-btn');
    if (scroller && scrollLeftBtn && scrollRightBtn) {
        const card = scroller.querySelector('.snap-center');
        const cardWidth = card.offsetWidth + parseInt(getComputedStyle(card.parentElement).gap);

        scrollRightBtn.addEventListener('click', () => {
            scroller.scrollBy({ left: cardWidth, behavior: 'smooth' });
        });
        scrollLeftBtn.addEventListener('click', () => {
            scroller.scrollBy({ left: -cardWidth, behavior: 'smooth' });
        });
    }

    // --- Video Uploader ---
    const videoUploadInput = document.getElementById('video-upload');
    const videoPlayer = document.getElementById('video-player');
    const videoUploadLabel = document.getElementById('video-upload-label');

    if(videoUploadInput && videoPlayer && videoUploadLabel) {
        videoUploadLabel.addEventListener('click', () => {
            videoUploadInput.click();
        });

        videoUploadInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (file) {
                const videoURL = URL.createObjectURL(file);
                videoPlayer.src = videoURL;
                videoPlayer.classList.remove('hidden');
                videoUploadLabel.classList.add('hidden');
                videoPlayer.play();
            }
        });
    }


    // --- Sakura Petal Animation ---
    const canvas = document.getElementById('sakura-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        let petals = [];
        const numPetals = 10;

        // Petal style: 'rose' (red), 'tulip' (colorful gradients) or 'off'
        const PETAL_MODES = ['rose', 'tulip', 'off'];
        let petalMode = 'rose';
        try {
            const saved = localStorage.getItem('petal-mode');
            if (PETAL_MODES.includes(saved)) petalMode = saved;
        } catch (e) { /* storage blocked: use the default */ }

        // Tulip colors: [deep, light] pairs blended across each petal (pink only)
        const TULIP_COLORS = [
            ['#ff4d8d', '#ffc2d9'], // pink
        ];
        const randomTulip = () => TULIP_COLORS[Math.floor(Math.random() * TULIP_COLORS.length)];

        function resizeCanvas() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        function Petal() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height * 2 - canvas.height;
            this.w = 35 + Math.random() * 25;
            this.h = 30 + Math.random() * 20;
            this.opacity = this.w / 40;
            this.flip = Math.random();
            this.xSpeed = 1.5 + Math.random() * 2;
            this.ySpeed = 1 + Math.random() * 1;
            this.flipSpeed = Math.random() * 0.03;
            this.tulip = randomTulip();
        }

        Petal.prototype.draw = function() {
            if (this.y > canvas.height || this.x > canvas.width) {
                this.x = -this.w;
                this.y = Math.random() * canvas.height * 2 - canvas.height;
                this.xSpeed = 1.5 + Math.random() * 2;
                this.ySpeed = 1 + Math.random() * 1;
                this.flip = Math.random();
                this.tulip = randomTulip();
            }
            ctx.globalAlpha = this.opacity;
            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.bezierCurveTo(this.x + this.w / 2, this.y - this.h / 2, this.x + this.w, this.y, this.x + this.w / 2, this.y + this.h / 2);
            ctx.bezierCurveTo(this.x, this.y + this.h, this.x - this.w / 2, this.y, this.x, this.y);
            ctx.closePath();
            if (petalMode === 'tulip') {
                const g = ctx.createLinearGradient(this.x - this.w / 2, this.y - this.h / 2, this.x + this.w, this.y + this.h);
                g.addColorStop(0, this.tulip[0]);
                g.addColorStop(1, this.tulip[1]);
                ctx.fillStyle = g;
            } else {
                ctx.fillStyle = '#C0003C';
            }
            ctx.fill();
        }

        Petal.prototype.update = function() {
            this.x += this.xSpeed;
            this.y += this.ySpeed;
            this.flip += this.flipSpeed;
            this.draw();
        }

        function createPetals() {
            petals = [];
            for (let i = 0; i < numPetals; i++) {
                petals.push(new Petal());
            }
        }

        function animate() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (petalMode !== 'off') {
                petals.forEach(petal => {
                    petal.update();
                });
            }
            requestAnimationFrame(animate);
        }

        createPetals();
        animate();

        // --- Petal button: roses -> tulips -> off -> roses ---
        const petalButton = document.getElementById('petal-toggle');
        const PETAL_LABELS = {
            rose:  { icon: '🌹', text: 'Rose petals' },
            tulip: { icon: '🌷', text: 'Tulip petals' },
            off:   { icon: '🌹', text: 'Petals off' },
        };

        function updatePetalButton() {
            const label = PETAL_LABELS[petalMode];
            petalButton.querySelector('.petal-icon').textContent = label.icon;
            petalButton.querySelector('.petal-label').textContent = label.text;
            petalButton.classList.toggle('is-off', petalMode === 'off');
            petalButton.setAttribute('aria-label', label.text + ' (click to change)');
        }

        petalButton.addEventListener('click', () => {
            petalMode = PETAL_MODES[(PETAL_MODES.indexOf(petalMode) + 1) % PETAL_MODES.length];
            try { localStorage.setItem('petal-mode', petalMode); } catch (e) { /* not saved */ }
            updatePetalButton();
        });
        updatePetalButton();
    }


    // --- Intro Screen ---
    const introScreen = document.getElementById('intro-screen');
    const enterBtn = document.getElementById('enter-btn');
    const bgMusic = document.getElementById('bg-music');
    const introCanvas = document.getElementById('intro-canvas');

    // Rose petals on intro screen too
    if (introCanvas) {
        const ictx = introCanvas.getContext('2d');
        let introPetals = [];
        const numPetals2 = 10;
        introCanvas.width = window.innerWidth;
        introCanvas.height = window.innerHeight;

        window.addEventListener('resize', () => {
            introCanvas.width = window.innerWidth;
            introCanvas.height = window.innerHeight;
        });

        function IntroPetal() {
            this.x = Math.random() * introCanvas.width;
            this.y = Math.random() * introCanvas.height * 2 - introCanvas.height;
            this.w = 35 + Math.random() * 25;
            this.h = 30 + Math.random() * 20;
            this.opacity = this.w / 40;
            this.flip = Math.random();
            this.xSpeed = 1.5 + Math.random() * 2;
            this.ySpeed = 1 + Math.random() * 1;
            this.flipSpeed = Math.random() * 0.03;
        }

        IntroPetal.prototype.draw = function() {
            if (this.y > introCanvas.height || this.x > introCanvas.width) {
                this.x = -this.w;
                this.y = Math.random() * introCanvas.height * 2 - introCanvas.height;
                this.xSpeed = 1.5 + Math.random() * 2;
                this.ySpeed = 1 + Math.random() * 1;
                this.flip = Math.random();
            }
            ictx.globalAlpha = this.opacity;
            ictx.beginPath();
            ictx.moveTo(this.x, this.y);
            ictx.bezierCurveTo(this.x + this.w / 2, this.y - this.h / 2, this.x + this.w, this.y, this.x + this.w / 2, this.y + this.h / 2);
            ictx.bezierCurveTo(this.x, this.y + this.h, this.x - this.w / 2, this.y, this.x, this.y);
            ictx.closePath();
            ictx.fillStyle = '#C0003C';
            ictx.fill();
        }

        IntroPetal.prototype.update = function() {
            this.x += this.xSpeed;
            this.y += this.ySpeed;
            this.flip += this.flipSpeed;
            this.draw();
        }

        function createPetals2() {
            introPetals = [];
            for (let i = 0; i < numPetals2; i++) {
                introPetals.push(new IntroPetal());
            }
        }

        function animateIntro() {
            if (!introScreen.classList.contains('hidden')) {
                ictx.clearRect(0, 0, introCanvas.width, introCanvas.height);
                introPetals.forEach(p => p.update());
                requestAnimationFrame(animateIntro);
            }
        }
        createPetals2()
        animateIntro();
    }

    // --- Music Control (pause / resume) ---
    const musicControl = document.getElementById('music-control');
    const musicToggle = document.getElementById('music-toggle');
    const musicStatus = document.getElementById('music-status');
    const musicTitle = document.getElementById('music-title');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let currentTitle = '';

    // Shows the song title; if it is too long to fit, it scrolls in a loop
    function setTitle(title) {
        currentTitle = title;
        musicTitle.classList.remove('is-scrolling');
        musicTitle.textContent = title;
        musicTitle.title = title; // full title on long hover, too

        const overflow = musicTitle.scrollWidth > musicTitle.clientWidth + 1;
        if (!overflow || reduceMotion.matches) return; // short title (or reduced motion): show as-is

        // Two copies side by side: moving left by one copy loops seamlessly
        const track = document.createElement('span');
        track.className = 'marquee-track';
        for (let i = 0; i < 2; i++) {
            const copy = document.createElement('span');
            copy.className = 'marquee-text';
            copy.textContent = title;
            if (i === 1) copy.setAttribute('aria-hidden', 'true');
            track.appendChild(copy);
        }
        musicTitle.textContent = '';
        musicTitle.appendChild(track);
        musicTitle.classList.add('is-scrolling');

        // Same reading speed for every title (~35px per second)
        const distance = track.scrollWidth / 2;
        musicTitle.style.setProperty('--marquee-duration', (distance / 35).toFixed(1) + 's');
    }
    window.addEventListener('resize', () => { if (currentTitle) setTitle(currentTitle); });

    // --- Playlist: plays every song in songs/playlist.js, then starts over ---
    const playlist = (window.PLAYLIST || []).filter(song => song && song.file);
    let currentSong = 0;

    function loadSong(index) {
        if (playlist.length === 0) return;
        currentSong = (index + playlist.length) % playlist.length;
        const song = playlist[currentSong];
        bgMusic.src = 'songs/' + encodeURIComponent(song.file);
        setTitle(song.title || song.file.replace(/\.[^.]+$/, ''));
    }

    function playNextSong() {
        loadSong(currentSong + 1);
        bgMusic.play().catch(() => {});
    }

    // Previous: restart the song if it's a few seconds in, otherwise go back one song
    function playPreviousSong() {
        if (bgMusic.currentTime > 3) {
            bgMusic.currentTime = 0;
        } else {
            loadSong(currentSong - 1);
        }
        bgMusic.play().catch(() => {});
    }

    document.getElementById('music-next').addEventListener('click', playNextSong);
    document.getElementById('music-prev').addEventListener('click', playPreviousSong);
    musicControl.classList.toggle('single-song', playlist.length < 2);

    // A single song simply repeats; several songs play one after another
    bgMusic.loop = playlist.length === 1;
    bgMusic.addEventListener('ended', playNextSong);
    // If a song file is missing or broken, skip to the next one
    let failedInARow = 0;
    bgMusic.addEventListener('error', () => {
        failedInARow++;
        if (failedInARow < playlist.length) playNextSong();
    });
    bgMusic.addEventListener('playing', () => { failedInARow = 0; });

    loadSong(0);
    if (playlist.length === 0) setTitle('No songs in songs/playlist.js');

    function updateMusicControl() {
        const paused = bgMusic.paused;
        musicControl.classList.toggle('is-paused', paused);
        musicStatus.textContent = paused ? '❚❚ Paused' : '♪ Now playing';
        musicToggle.setAttribute('aria-label', paused ? 'Play music' : 'Pause music');
    }

    musicToggle.addEventListener('click', () => {
        if (bgMusic.paused) {
            bgMusic.play().catch(() => {});
        } else {
            bgMusic.pause();
        }
    });
    // Keep the icon in sync with the real audio state
    bgMusic.addEventListener('play', updateMusicControl);
    bgMusic.addEventListener('pause', updateMusicControl);
    updateMusicControl();

    // When button is clicked
    enterBtn.addEventListener('click', () => {
        // Start music
        bgMusic.volume = 1.0;
        bgMusic.play().catch(() => {});

        // Show the music control button
        musicControl.classList.remove('is-hidden');
        document.getElementById('petal-toggle').classList.remove('is-hidden');
        
        // Unlock scroll
        document.body.style.overflow = 'visible';

        // Fade out intro screen
        introScreen.style.transition = 'opacity 1.5s ease';
        introScreen.style.opacity = '0';

        setTimeout(() => {
            introScreen.classList.add('hidden');
        }, 1500);

        // ← start typing ONLY after button is clicked
        setTimeout(writeText, 1600); // small delay so intro finishes fading first
    });

    const text = document.getElementById("text");
    const speedEl = document.getElementById("speed");
    const prog = text.innerText;  // ← reads whatever you wrote in the HTML
    let idx = 1;
    let speed = 300 / speedEl.value; // Calculate initial speed

    text.innerText = '';  // ← clears it so the typing starts from scratch

    writeText();

    function writeText() {
        text.innerText = prog.slice(0, idx);
        idx++;

        if (idx > prog.length) {
            // idx = 1;
            return;
        }

        // This makes the function call itself repeatedly
        setTimeout(writeText, speed);
    }

    // Optional: Update speed dynamically when the input changes
    speedEl.addEventListener('input', (e) => speed = 300 / e.target.value);
});

