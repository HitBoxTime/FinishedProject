class BattleshipGame {
    constructor() {
        this.gridSize = 10;
        this.ships = [];
        this.selectedShip = null;
        this.shipOrientation = 'horizontal';
        this.phase = 'setup';
        this.playerShots = new Set();
        this.aiShots = new Set();
        this.surroundingCells = new Set();
        this.isPlayerTurn = true;
        this.waitingForServer = false;
        this.aiShips = [];
        
        this.initializeEventListeners();
        this.renderSetupGrid();
        this.updateShipsList();
    }
    
    initializeEventListeners() {
        document.getElementById('start-game').addEventListener('click', () => this.startGame());
        document.getElementById('reset-ships').addEventListener('click', () => this.resetShips());
        document.getElementById('random-place').addEventListener('click', () => this.randomPlaceShips());
        document.getElementById('new-game').addEventListener('click', () => this.newGame());
        document.getElementById('modal-ok').addEventListener('click', () => this.hideModal());
        
        document.querySelectorAll('.ship-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.classList.contains('used')) {
                    this.selectShip(parseInt(e.target.dataset.length));
                }
            });
        });
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
                this.rotateShip();
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                this.removeSelectedShip();
            }
        });
    }
    
    renderSetupGrid() {
        const grid = document.getElementById('player-grid');
        grid.innerHTML = '';
        
        for (let y = 0; y < this.gridSize; y++) {
            for (let x = 0; x < this.gridSize; x++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.x = x;
                cell.dataset.y = y;
                
                cell.addEventListener('click', () => this.placeShip(x, y));
                cell.addEventListener('mouseover', () => this.showShipPreview(x, y));
                cell.addEventListener('mouseout', () => this.hideShipPreview());
                
                grid.appendChild(cell);
            }
        }
        
        this.updateGrid();
    }
    
    renderBattleGrids() {
        this.renderBattleGrid('player-battle-grid', true);
        this.renderBattleGrid('ai-battle-grid', false);
    }
    
    renderBattleGrid(gridId, showShips) {
        const grid = document.getElementById(gridId);
        grid.innerHTML = '';
        
        for (let y = 0; y < this.gridSize; y++) {
            for (let x = 0; x < this.gridSize; x++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.x = x;
                cell.dataset.y = y;
                
                if (gridId === 'ai-battle-grid') {
                    cell.addEventListener('click', () => {
                        if (this.canPlayerShoot()) {
                            this.playerFire(x, y);
                        }
                    });
                }
                
                grid.appendChild(cell);
            }
        }
        
        if (showShips) {
            this.updateBattleGrid();
        }
        
        this.updateAllCells();
    }
    
    canPlayerShoot() {
        return this.isPlayerTurn && !this.waitingForServer && this.phase === 'battle';
    }
    
    canShootAtCell(x, y) {
        const cellKey = `${x},${y}`;
        if (this.playerShots.has(cellKey)) {
            return false;
        }

        return true;
    }
    
    updateAllCells() {
        for (let y = 0; y < this.gridSize; y++) {
            for (let x = 0; x < this.gridSize; x++) {
                const cellKey = `${x},${y}`;
                const aiCell = document.querySelector(`#ai-battle-grid .cell[data-x="${x}"][data-y="${y}"]`);
                const playerCell = document.querySelector(`#player-battle-grid .cell[data-x="${x}"][data-y="${y}"]`);
                
                if (aiCell) {
                    this.updateAICellState(aiCell, x, y);
                }
                
                if (playerCell) {
                    this.updatePlayerCellState(playerCell, x, y);
                }
            }
        }
    }
    
    updateAICellState(cell, x, y) {
        const cellKey = `${x},${y}`;
        
        cell.classList.remove('hit', 'miss', 'sunk', 'surrounding', 'ship', 'ship-sunk');
        
        const hasAIShip = this.aiShips.some(ship => 
            ship.positions.some(pos => pos.x === x && pos.y === y)
        );

        if (this.playerShots.has(cellKey)) {
            if (hasAIShip) {
                cell.classList.add('hit');
                const sunkShip = this.aiShips.find(ship => 
                    ship.positions.some(pos => pos.x === x && pos.y === y) && ship.sunk
                );
                if (sunkShip) {
                    cell.classList.add('sunk');
                    cell.classList.add('ship-sunk');
                }
            } else {
                cell.classList.add('miss');
            }
        }

        if (this.surroundingCells.has(cellKey) && !this.playerShots.has(cellKey)) {
            cell.classList.add('surrounding');
            cell.title = 'Возможно пусто (рядом потопленный корабль)';
        }

        if (hasAIShip) {
            const sunkShip = this.aiShips.find(ship => 
                ship.positions.some(pos => pos.x === x && pos.y === y) && ship.sunk
            );
            if (sunkShip) {
                cell.classList.add('ship');
                cell.classList.add('ship-sunk');
            }
        }
    }
    
    updatePlayerCellState(cell, x, y) {
        const cellKey = `${x},${y}`;

        cell.classList.remove('hit', 'miss', 'sunk', 'surrounding', 'ship', 'ship-sunk');

        const hasShip = this.ships.some(ship => 
            ship.positions.some(pos => pos.x === x && pos.y === y)
        );

        if (this.aiShots.has(cellKey)) {
            if (hasShip) {
                cell.classList.add('hit');
                const sunkShip = this.ships.find(ship => 
                    ship.positions.some(pos => pos.x === x && pos.y === y) && ship.sunk
                );
                if (sunkShip) {
                    cell.classList.add('sunk');
                    cell.classList.add('ship-sunk');
                }
            } else {
                cell.classList.add('miss');
            }
        }

        if (hasShip) {
            cell.classList.add('ship');
            const sunkShip = this.ships.find(ship => 
                ship.positions.some(pos => pos.x === x && pos.y === y) && ship.sunk
            );
            if (sunkShip) {
                cell.classList.add('ship-sunk');
            }
        }
    }
    
    updateGrid() {
        document.querySelectorAll('#player-grid .cell, #player-battle-grid .cell').forEach(cell => {
            cell.classList.remove('ship', 'ship-sunk', 'preview', 'preview-invalid', 'hit', 'miss', 'sunk', 'surrounding');
        });
        
        this.ships.forEach(ship => {
            ship.positions.forEach(pos => {
                const selector = this.phase === 'setup' ? 
                    `#player-grid .cell[data-x="${pos.x}"][data-y="${pos.y}"]` :
                    `#player-battle-grid .cell[data-x="${pos.x}"][data-y="${pos.y}"]`;
                const cell = document.querySelector(selector);
                if (cell) {
                    cell.classList.add('ship');
                    if (ship.sunk) {
                        cell.classList.add('ship-sunk');
                    }
                }
            });
        });
    }
    
    updateBattleGrid() {
        this.updateAllCells();
    }
    
    selectShip(length) {
        this.selectedShip = length;
        
        document.querySelectorAll('.ship-item').forEach(item => {
            item.classList.remove('selected');
            if (parseInt(item.dataset.length) === length) {
                item.classList.add('selected');
            }
        });
    }
    
    rotateShip() {
        if (this.selectedShip) {
            this.shipOrientation = this.shipOrientation === 'horizontal' ? 'vertical' : 'horizontal';
        }
    }
    
    placeShip(x, y) {
        if (!this.selectedShip) return;
        
        const positions = this.calculateShipPositions(this.selectedShip, x, y, this.shipOrientation);
        if (!positions) return;
        
        if (!this.isValidPlacement(positions)) {
            this.showMessage('Недопустимая позиция для корабля!', 'error');
            return;
        }
        
        this.ships.push({
            length: this.selectedShip,
            positions: positions,
            orientation: this.shipOrientation,
            sunk: false
        });
        
        this.updateGrid();
        this.updateShipsList();
        this.checkGameReady();
    }
    
    calculateShipPositions(length, x, y, orientation) {
        const positions = [];
        
        for (let i = 0; i < length; i++) {
            if (orientation === 'horizontal') {
                if (x + i >= this.gridSize) return null;
                positions.push({ x: x + i, y: y });
            } else {
                if (y + i >= this.gridSize) return null;
                positions.push({ x: x, y: y + i });
            }
        }
        
        return positions;
    }
    
    isValidPlacement(newPositions) {
        for (const pos of newPositions) {
            if (pos.x < 0 || pos.x >= this.gridSize || pos.y < 0 || pos.y >= this.gridSize) {
                return false;
            }
        }
        
        for (const existingShip of this.ships) {
            for (const existingPos of existingShip.positions) {
                for (const newPos of newPositions) {
                    const dx = Math.abs(existingPos.x - newPos.x);
                    const dy = Math.abs(existingPos.y - newPos.y);
                    if (dx <= 1 && dy <= 1) {
                        return false;
                    }
                }
            }
        }
        
        return true;
    }
    
    showShipPreview(x, y) {
        if (!this.selectedShip) return;
        
        const positions = this.calculateShipPositions(this.selectedShip, x, y, this.shipOrientation);
        if (!positions) return;
        
        const isValid = this.isValidPlacement(positions);
        
        positions.forEach(pos => {
            const cell = document.querySelector(`#player-grid .cell[data-x="${pos.x}"][data-y="${pos.y}"]`);
            if (cell) {
                cell.classList.add('preview');
                if (!isValid) {
                    cell.classList.add('preview-invalid');
                }
            }
        });
    }
    
    hideShipPreview() {
        document.querySelectorAll('#player-grid .cell.preview').forEach(cell => {
            cell.classList.remove('preview', 'preview-invalid');
        });
    }
    
    removeSelectedShip() {
        if (!this.selectedShip) return;
        
        for (let i = this.ships.length - 1; i >= 0; i--) {
            if (this.ships[i].length === this.selectedShip) {
                this.ships.splice(i, 1);
                break;
            }
        }
        
        this.updateGrid();
        this.updateShipsList();
        this.checkGameReady();
    }
    
    updateShipsList() {
        const shipCounts = { 4: 0, 3: 0, 2: 0, 1: 0 };
        
        this.ships.forEach(ship => {
            shipCounts[ship.length]++;
        });
        
        document.querySelectorAll('.ship-item').forEach(item => {
            const length = parseInt(item.dataset.length);
            const required = this.getRequiredShipCount(length);
            
            if (shipCounts[length] >= required) {
                item.classList.add('used');
                item.classList.remove('selected');
            } else {
                item.classList.remove('used');
            }
            
            const baseText = item.textContent.split('(')[0].trim();
            item.textContent = `${baseText} (${shipCounts[length]}/${required})`;
        });
        
        if (this.selectedShip && shipCounts[this.selectedShip] >= this.getRequiredShipCount(this.selectedShip)) {
            this.selectedShip = null;
        }
    }
    
    getRequiredShipCount(length) {
        const requirements = { 4: 1, 3: 2, 2: 3, 1: 4 };
        return requirements[length];
    }
    
    checkGameReady() {
        const requiredShips = [
            { length: 4, count: 1 },
            { length: 3, count: 2 },
            { length: 2, count: 3 },
            { length: 1, count: 4 }
        ];
        
        const shipCounts = { 4: 0, 3: 0, 2: 0, 1: 0 };
        this.ships.forEach(ship => {
            shipCounts[ship.length]++;
        });
        
        const allShipsPlaced = requiredShips.every(req => shipCounts[req.length] === req.count);
        document.getElementById('start-game').disabled = !allShipsPlaced;
        
        return allShipsPlaced;
    }
    
    async startGame() {
        if (!this.checkGameReady()) {
            this.showMessage('Расставьте все корабли перед началом игры!', 'error');
            return;
        }
        
        try {
            const response = await fetch('/setup', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ships: this.ships
                })
            });
            
            const result = await response.json();
            
            if (result.status === 'success') {
                this.phase = 'battle';
                this.isPlayerTurn = true;
                this.waitingForServer = false;
                this.playerShots.clear();
                this.aiShots.clear();
                this.surroundingCells.clear();
                
                this.aiShips = result.ai_ships || [];
                
                document.getElementById('setup-phase').classList.add('hidden');
                document.getElementById('battle-phase').classList.remove('hidden');
                this.renderBattleGrids();
                this.showMessage('Игра началась! Ваш ход.', 'info');
            }
        } catch (error) {
            this.showMessage('Ошибка при запуске игры', 'error');
            console.error('Error starting game:', error);
        }
    }
    
    async playerFire(x, y) {
        if (!this.canPlayerShoot()) {
            return;
        }

        if (!this.canShootAtCell(x, y)) {
            const cellKey = `${x},${y}`;
            if (this.playerShots.has(cellKey)) {
                this.showMessage('Вы уже стреляли в эту клетку!', 'error');
            } else if (this.surroundingCells.has(cellKey)) {
                this.showMessage('Нельзя стрелять в клетку вокруг потопленного корабля!', 'error');
            }
            return;
        }

        this.waitingForServer = true;
        this.isPlayerTurn = false;

        try {
            const response = await fetch('/fire', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ x, y })
            });

            const result = await response.json();

            if (result.error) {
                this.showMessage(result.error, 'error');
                this.waitingForServer = false;
                this.isPlayerTurn = true; 
                return;
            }

            this.processShotResult(result);

        } catch (error) {
            this.showMessage('Ошибка при выполнении выстрела', 'error');
            console.error('Error firing:', error);
            this.waitingForServer = false;
            this.isPlayerTurn = true;
        }
    }
    
    processShotResult(result) {
        this.waitingForServer = false;  

        const playerShot = result.player_shot;
        const cellKey = `${playerShot.x},${playerShot.y}`;
        
        this.playerShots.add(cellKey);
        
        const aiCell = document.querySelector(`#ai-battle-grid .cell[data-x="${playerShot.x}"][data-y="${playerShot.y}"]`);
        
        if (result.ai_ships) {
            this.aiShips = result.ai_ships;
        }

        if (playerShot.result === 'hit' || playerShot.result === 'sunk') {
            aiCell.classList.add('hit');
            if (playerShot.ship_sunk) {
                aiCell.classList.add('sunk');
                this.showMessage(`Вы потопили корабль противника!`, 'success');

                if (playerShot.surrounding_cells) {
                    playerShot.surrounding_cells.forEach(cell => {
                        const surroundingKey = `${cell.x},${cell.y}`;
                        const surroundingCell = document.querySelector(`#ai-battle-grid .cell[data-x="${cell.x}"][data-y="${cell.y}"]`);

                        this.surroundingCells.add(surroundingKey);

                        if (surroundingCell && !surroundingCell.classList.contains('hit') && !surroundingCell.classList.contains('miss')) {
                            surroundingCell.classList.add('surrounding');
                            surroundingCell.title = 'Возможно пусто (рядом потопленный корабль)';
                        }
                    });
                }
            } else {
                this.showMessage(`Попадание! Продолжайте стрелять.`, 'success');
                this.isPlayerTurn = true;
                this.updateAllCells();
                return;
            }
        } else {
            aiCell.classList.add('miss');
            this.showMessage(`Промах! Ход противника.`, 'info');
        }

        if (result.ai_shot) {
            const aiShot = result.ai_shot;
            const aiCellKey = `${aiShot.x},${aiShot.y}`;

            this.aiShots.add(aiCellKey);

            const playerCell = document.querySelector(`#player-battle-grid .cell[data-x="${aiShot.x}"][data-y="${aiShot.y}"]`);

            if (result.player_ships) {
                this.ships = result.player_ships;
            }

            if (aiShot.result === 'hit' || aiShot.result === 'sunk') {
                playerCell.classList.add('hit');
                if (aiShot.ship_sunk) {
                    playerCell.classList.add('sunk');
                    this.showMessage(`Противник потопил ваш корабль!`, 'warning');

                    if (aiShot.surrounding_cells) {
                        aiShot.surrounding_cells.forEach(cell => {
                            const surroundingKey = `${cell.x},${cell.y}`;
                            const surroundingCell = document.querySelector(`#player-battle-grid .cell[data-x="${cell.x}"][data-y="${cell.y}"]`);

                            if (surroundingCell && !surroundingCell.classList.contains('hit') && !surroundingCell.classList.contains('miss')) {
                                surroundingCell.classList.add('surrounding');
                                surroundingCell.classList.add('miss');
                                surroundingCell.title = 'Пусто (рядом потопленный корабль)';
                            }
                        });
                    }
                } else {
                    this.showMessage(`Противник попал по вашему кораблю!`, 'warning');
                }
            } else {
                playerCell.classList.add('miss');
                this.showMessage(`Противник промахнулся! Теперь ваш ход.`, 'info');
            }
        }

        this.updateAllCells();

        this.isPlayerTurn = true;

        if (result.game_over) {
            this.isPlayerTurn = false;
            if (result.winner === 'player') {
                this.showModal('Поздравляем!', 'Вы выиграли! Все корабли противника потоплены.');
            } else {
                this.showModal('Игра окончена', 'Вы проиграли. Все ваши корабли потоплены.');
            }
        }
    }
     
    randomPlaceShips() {
        this.ships = [];
        const shipsToPlace = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
        
        shipsToPlace.forEach(length => {
            let placed = false;
            let attempts = 0;
            
            while (!placed && attempts < 100) {
                attempts++;
                const orientation = Math.random() > 0.5 ? 'horizontal' : 'vertical';
                const x = Math.floor(Math.random() * this.gridSize);
                const y = Math.floor(Math.random() * this.gridSize);
                
                const positions = this.calculateShipPositions(length, x, y, orientation);
                if (positions && this.isValidPlacement(positions)) {
                    this.ships.push({
                        length: length,
                        positions: positions,
                        orientation: orientation,
                        sunk: false
                    });
                    placed = true;
                }
            }
        });
        
        this.updateGrid();
        this.updateShipsList();
        this.checkGameReady();
    }
    
    resetShips() {
        this.ships = [];
        this.selectedShip = null;
        this.updateGrid();
        this.updateShipsList();
        this.checkGameReady();
    }
    
    newGame() {
        this.phase = 'setup';
        this.ships = [];
        this.selectedShip = null;
        this.shipOrientation = 'horizontal';
        this.playerShots.clear();
        this.aiShots.clear();
        this.surroundingCells.clear();
        this.aiShips = [];
        this.isPlayerTurn = true;
        this.waitingForServer = false;
        
        document.getElementById('setup-phase').classList.remove('hidden');
        document.getElementById('battle-phase').classList.add('hidden');
        
        this.renderSetupGrid();
        this.updateShipsList();
        this.showMessage('', 'info');
    }
    
    showMessage(message, type) {
        const messageDiv = document.getElementById('game-messages');
        messageDiv.textContent = message;
        messageDiv.className = 'messages';
        messageDiv.classList.add(type);
    }
    
    showModal(title, message) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        document.getElementById('message-modal').classList.remove('hidden');
    }
    
    hideModal() {
        document.getElementById('message-modal').classList.add('hidden');
        this.newGame();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new BattleshipGame();
});