class InvestigationBoard {
    constructor() {
        this.stickers = [];
        this.connections = [];
        this.draggedSticker = null;
        this.connectingFrom = null;
        this.offset = { x: 0, y: 0 };
        this.saveTimeout = null;

        this.board = document.getElementById('board');
        this.stickersContainer = document.getElementById('stickersContainer');
        this.svg = document.getElementById('connectionsSvg');
        this.statusIndicator = document.getElementById('statusIndicator');
        this.statusText = document.getElementById('statusText');

        this.init();
    }

    init() {
        document.getElementById('addStickerBtn').addEventListener('click', () => this.addSticker());
        document.getElementById('clearConnectionsBtn').addEventListener('click', () => this.clearAllConnections());

        document.addEventListener('mousemove', (e) => this.onMouseMove(e));
        document.addEventListener('mouseup', () => this.onMouseUp());

        // Touch events for mobile
        document.addEventListener('touchmove', (e) => this.onTouchMove(e));
        document.addEventListener('touchend', () => this.onMouseUp());

        this.loadData();
    }

    updateContainerHeight() {
        if (this.stickers.length === 0) return;

        let maxY = 0;
        this.stickers.forEach(sticker => {
            const stickerBottom = sticker.y + 200; // sticker height + padding
            if (stickerBottom > maxY) maxY = stickerBottom;
        });

        // Set minimum height to viewport, but grow as needed
        const minHeight = window.innerHeight - 70;
        const newHeight = Math.max(minHeight, maxY + 200);

        this.stickersContainer.style.minHeight = newHeight + 'px';
        this.svg.style.height = newHeight + 'px';
    }

    addSticker(data = null) {
        const colors = ['#ffeaa7', '#fab1a0', '#74b9ff', '#55efc4', '#a29bfe', '#fd79a8'];

        const sticker = data || {
            id: Date.now(),
            text: '',
            // Place sticker in the center of current viewport
            x: this.board.scrollLeft + (this.board.clientWidth / 2) - 100, // center horizontally
            y: this.board.scrollTop + (this.board.clientHeight / 2) - 75,  // center vertically
            color: colors[Math.floor(Math.random() * colors.length)]
        };

        this.stickers.push(sticker);
        this.renderSticker(sticker);
        this.updateContainerHeight();
        this.saveData();
    }

    renderSticker(sticker) {
        const stickerEl = document.createElement('div');
        stickerEl.className = 'sticker';
        stickerEl.style.left = sticker.x + 'px';
        stickerEl.style.top = sticker.y + 'px';
        stickerEl.style.background = sticker.color;
        stickerEl.dataset.id = sticker.id;

        stickerEl.innerHTML = `
            <div class="sticker-header">
                <div class="sticker-actions">
                    <button class="sticker-btn connect" data-id="${sticker.id}">Connect</button>
                    <button class="sticker-btn delete" data-id="${sticker.id}">Delete</button>
                </div>
            </div>
            <textarea placeholder="Write your note here...">${sticker.text}</textarea>
        `;

        stickerEl.addEventListener('mousedown', (e) => this.startDrag(e, sticker));
        stickerEl.addEventListener('touchstart', (e) => this.startDrag(e, sticker));

        const textarea = stickerEl.querySelector('textarea');
        textarea.addEventListener('input', (e) => {
            sticker.text = e.target.value;
            this.saveData();
        });

        const connectBtn = stickerEl.querySelector('.sticker-btn.connect');
        connectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleConnection(sticker.id, connectBtn);
        });

        const deleteBtn = stickerEl.querySelector('.sticker-btn.delete');
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deleteSticker(sticker.id);
        });

        this.stickersContainer.appendChild(stickerEl);
    }

    startDrag(e, sticker) {
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;

        e.preventDefault(); // Prevent text selection

        this.draggedSticker = sticker;
        const stickerEl = document.querySelector(`[data-id="${sticker.id}"]`);
        const rect = stickerEl.getBoundingClientRect();

        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);

        this.offset = {
            x: clientX - rect.left,
            y: clientY - rect.top
        };

        stickerEl.classList.add('dragging');
    }

    onMouseMove(e) {
        if (!this.draggedSticker) return;
        this.handleDrag(e.clientX, e.clientY);
    }

    onTouchMove(e) {
        if (!this.draggedSticker || !e.touches[0]) return;
        e.preventDefault();
        this.handleDrag(e.touches[0].clientX, e.touches[0].clientY);
    }

    handleDrag(clientX, clientY) {
        const boardRect = this.board.getBoundingClientRect();
        const x = clientX - boardRect.left - this.offset.x + this.board.scrollLeft;
        const y = clientY - boardRect.top - this.offset.y + this.board.scrollTop;

        this.draggedSticker.x = Math.max(0, x);
        this.draggedSticker.y = Math.max(0, y);

        const stickerEl = document.querySelector(`[data-id="${this.draggedSticker.id}"]`);
        stickerEl.style.left = this.draggedSticker.x + 'px';
        stickerEl.style.top = this.draggedSticker.y + 'px';

        this.updateContainerHeight();
        this.renderConnections();
    }

    onMouseUp() {
        if (this.draggedSticker) {
            const stickerEl = document.querySelector(`[data-id="${this.draggedSticker.id}"]`);
            stickerEl.classList.remove('dragging');
            this.saveData();
            this.draggedSticker = null;
        }
    }

    toggleConnection(id, btnElement) {
        if (this.connectingFrom === null) {
            this.connectingFrom = id;
            btnElement.classList.add('active');
            btnElement.textContent = 'Cancel';
        } else if (this.connectingFrom === id) {
            this.connectingFrom = null;
            btnElement.classList.remove('active');
            btnElement.textContent = 'Connect';
        } else {
            const existingIndex = this.connections.findIndex(
                c => (c.from === this.connectingFrom && c.to === id) ||
                    (c.from === id && c.to === this.connectingFrom)
            );

            if (existingIndex !== -1) {
                this.connections.splice(existingIndex, 1);
            } else {
                this.connections.push({
                    from: this.connectingFrom,
                    to: id
                });
            }

            const fromBtn = document.querySelector(`[data-id="${this.connectingFrom}"] .connect`);
            if (fromBtn) {
                fromBtn.classList.remove('active');
                fromBtn.textContent = 'Connect';
            }

            this.connectingFrom = null;
            this.renderConnections();
            this.saveData();
        }
    }

    deleteSticker(id) {
        this.stickers = this.stickers.filter(s => s.id !== id);
        this.connections = this.connections.filter(c => c.from !== id && c.to !== id);

        const stickerEl = document.querySelector(`[data-id="${id}"]`);
        if (stickerEl) stickerEl.remove();

        this.updateContainerHeight();
        this.renderConnections();
        this.saveData();
    }

    clearAllConnections() {
        if (confirm('Are you sure you want to remove all connections?')) {
            this.connections = [];
            this.renderConnections();
            this.saveData();
        }
    }

    renderConnections() {
        this.svg.innerHTML = '';

        this.connections.forEach((conn, index) => {
            const fromSticker = this.stickers.find(s => s.id === conn.from);
            const toSticker = this.stickers.find(s => s.id === conn.to);

            if (!fromSticker || !toSticker) return;

            const fromX = fromSticker.x + 100;
            const fromY = fromSticker.y + 75;
            const toX = toSticker.x + 100;
            const toY = toSticker.y + 75;

            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', fromX);
            line.setAttribute('y1', fromY);
            line.setAttribute('x2', toX);
            line.setAttribute('y2', toY);
            line.setAttribute('class', 'connection-line');
            line.style.cursor = 'pointer';

            line.addEventListener('click', () => {
                if (confirm('Delete this connection?')) {
                    this.connections.splice(index, 1);
                    this.renderConnections();
                    this.saveData();
                }
            });

            this.svg.appendChild(line);
        });
    }

    updateStatus(status, text) {
        this.statusIndicator.className = `status ${status}`;
        this.statusText.textContent = text;
    }

    async saveData() {
        clearTimeout(this.saveTimeout);

        this.saveTimeout = setTimeout(async () => {
            this.updateStatus('saving', 'Saving...');

            const data = {
                stickers: this.stickers,
                connections: this.connections
            };

            try {
                const response = await fetch(`https://api.jsonbin.io/v3/b/${CONFIG.JSONBIN_BIN_ID}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Master-Key': CONFIG.JSONBIN_API_KEY
                    },
                    body: JSON.stringify(data)
                });

                if (response.ok) {
                    this.updateStatus('saved', 'Saved');
                    setTimeout(() => this.updateStatus('', 'Ready'), 2000);
                } else {
                    throw new Error('Save failed');
                }
            } catch (error) {
                console.error('Error saving data:', error);
                this.updateStatus('error', 'Save failed');
            }
        }, 1000);
    }

    async loadData() {
        this.updateStatus('saving', 'Loading...');

        try {
            const response = await fetch(`https://api.jsonbin.io/v3/b/${CONFIG.JSONBIN_BIN_ID}/latest`, {
                headers: {
                    'X-Master-Key': CONFIG.JSONBIN_API_KEY
                }
            });

            if (response.ok) {
                const result = await response.json();
                const data = result.record;

                if (data.stickers && data.connections) {
                    this.stickers = data.stickers;
                    this.connections = data.connections;

                    this.stickers.forEach(sticker => this.renderSticker(sticker));
                    this.updateContainerHeight();
                    this.renderConnections();
                }

                this.updateStatus('saved', 'Loaded');
                setTimeout(() => this.updateStatus('', 'Ready'), 2000);
            } else {
                throw new Error('Load failed');
            }
        } catch (error) {
            console.error('Error loading data:', error);
            this.updateStatus('error', 'Load failed - Starting fresh');
            setTimeout(() => this.updateStatus('', 'Ready'), 3000);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new InvestigationBoard();
});