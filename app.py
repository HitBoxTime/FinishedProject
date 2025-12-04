from flask import Flask, render_template, request, jsonify
import random
import json
import os

app = Flask(__name__)

class Ship:
    def __init__(self, length, positions=None):
        self.length = length
        self.positions = positions or []
        self.hits = set()
    
    def is_sunk(self):
        return len(self.hits) == self.length
    
    def hit(self, position):
        if position in self.positions:
            self.hits.add(position)
            return True
        return False
    
    def get_surrounding_cells(self):
        """Возвращает только соседние клетки вокруг корабля (но не сам корабль)"""
        surrounding = set()
        for x, y in self.positions:
            for dx in [-1, 0, 1]:
                for dy in [-1, 0, 1]:
                    nx, ny = x + dx, y + dy
                    if (0 <= nx < 10 and 0 <= ny < 10 and 
                        (nx, ny) not in self.positions):
                        surrounding.add((nx, ny))
        return surrounding
    
class Player:
    def __init__(self, name):
        self.name = name
        self.ships = []
        self.shots = set()
        self.grid_size = 10
        self.missed_cells = set()  

    def add_ship(self, ship):
        self.ships.append(ship)
    
    def can_shoot_at(self, x, y):
        """Проверяет, можно ли стрелять в клетку"""
        position = (x, y)
        if position in self.shots:
            return False, "Уже стреляли в эту клетку"

        return True, ""
    
    def receive_shot(self, x, y):
        position = (x, y)
        
        can_shoot, reason = self.can_shoot_at(x, y)
        if not can_shoot:
            return "invalid", None
            
        self.shots.add(position)
        
        for ship in self.ships:
            if ship.hit(position):
                result = "sunk" if ship.is_sunk() else "hit"
                
                if ship.is_sunk():
                    surrounding_cells = ship.get_surrounding_cells()

                
                return result, ship
        return "miss", None
    
    def all_ships_sunk(self):
        return all(ship.is_sunk() for ship in self.ships)
    
    def get_ships_info(self):
        """Возвращает информацию о кораблях для клиента"""
        ships_info = []
        for ship in self.ships:
            ships_info.append({
                'length': ship.length,
                'positions': [{'x': x, 'y': y} for x, y in ship.positions],
                'sunk': ship.is_sunk()
            })
        return ships_info

class AIPlayer(Player):
    def __init__(self):
        super().__init__("AI") 
        self.last_hit = None
        self.potential_targets = []
        self.hunting_mode = False
        self.hunt_direction = None
    
    def is_valid_placement(self, new_positions):
        """Проверяет, можно ли разместить корабль в указанных позициях"""
        for x, y in new_positions:
            if x < 0 or x >= self.grid_size or y < 0 or y >= self.grid_size:
                return False
        
        for existing_ship in self.ships:
            for pos in existing_ship.positions:
                for new_pos in new_positions:
                    dx = abs(pos[0] - new_pos[0])
                    dy = abs(pos[1] - new_pos[1])
                    if dx <= 1 and dy <= 1:
                        return False
        return True
    
    def generate_ships(self):
        ships_config = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]
        self.ships = []
        
        for length in ships_config:
            placed = False
            attempts = 0
            while not placed and attempts < 100:
                attempts += 1
                horizontal = random.choice([True, False])
                if horizontal:
                    x = random.randint(0, self.grid_size - length)
                    y = random.randint(0, self.grid_size - 1)
                else:
                    x = random.randint(0, self.grid_size - 1)
                    y = random.randint(0, self.grid_size - length)
                
                positions = []
                for i in range(length):
                    if horizontal:
                        pos = (x + i, y)
                    else:
                        pos = (x, y + i)
                    positions.append(pos)
                
                if self.is_valid_placement(positions):
                    ship = Ship(length, positions)
                    self.add_ship(ship)
                    placed = True
    
    def make_shot(self, opponent):
        x, y = self.get_available_shot(opponent)

        result, ship = opponent.receive_shot(x, y)

        if result == "hit":
            if not self.hunting_mode:
                self.hunting_mode = True
                self.last_hit = (x, y)
                self.potential_targets = self.get_adjacent_cells(x, y, opponent)
            else:
                if self.hunt_direction is None:
                    self.determine_hunt_direction(x, y)
                self.last_hit = (x, y)
                self.add_targets_in_direction(x, y, opponent)
        elif result == "sunk":
            self.reset_hunting_mode()

            if ship:
                surrounding_cells = ship.get_surrounding_cells()
                self.missed_cells.update(surrounding_cells)
        elif result == "miss":
            if self.hunting_mode and self.hunt_direction:
                self.reverse_hunt_direction()

        return x, y, result, ship
    
    def get_adjacent_cells(self, x, y, opponent):
        """Получает все доступные соседние клетки"""
        cells = []
        directions = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        
        for dx, dy in directions:
            nx, ny = x + dx, y + dy
            if (0 <= nx < self.grid_size and 0 <= ny < self.grid_size):
                can_shoot, _ = opponent.can_shoot_at(nx, ny)
                if can_shoot and (nx, ny) not in self.shots:
                    cells.append((nx, ny))
        
        random.shuffle(cells)
        return cells
    
    def determine_hunt_direction(self, x, y):
        """Определяет направление для охоты на основе последних попаданий"""
        self.hunt_direction = random.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
    
    def add_targets_in_direction(self, x, y, opponent):
        """Добавляет цели в текущем направлении"""
        if self.hunt_direction:
            dx, dy = self.hunt_direction
            nx, ny = x + dx, y + dy
            while (0 <= nx < self.grid_size and 0 <= ny < self.grid_size):
                can_shoot, _ = opponent.can_shoot_at(nx, ny)
                if can_shoot and (nx, ny) not in self.shots and (nx, ny) not in self.potential_targets:
                    self.potential_targets.append((nx, ny))
                nx += dx
                ny += dy
    
    def reverse_hunt_direction(self):
        """Меняет направление охоты на противоположное"""
        if self.hunt_direction:
            dx, dy = self.hunt_direction
            self.hunt_direction = (-dx, -dy)
    
    def reset_hunting_mode(self):
        """Сбрасывает режим охоты"""
        self.hunting_mode = False
        self.last_hit = None
        self.potential_targets = []
        self.hunt_direction = None
    
    def get_available_shot(self, opponent):
        """Находит доступную клетку для выстрела"""
        if self.potential_targets:
            for i, (x, y) in enumerate(self.potential_targets):
                can_shoot, _ = opponent.can_shoot_at(x, y)
                if can_shoot and (x, y) not in self.shots:
                    del self.potential_targets[i]
                    return x, y
        
        if self.hunting_mode and self.last_hit and self.hunt_direction:
            x, y = self.last_hit
            dx, dy = self.hunt_direction
            nx, ny = x + dx, y + dy
            
            attempts = 0
            while attempts < 4:
                if (0 <= nx < self.grid_size and 0 <= ny < self.grid_size):
                    can_shoot, _ = opponent.can_shoot_at(nx, ny)
                    if can_shoot and (nx, ny) not in self.shots:
                        return nx, ny
                nx += dx
                ny += dy
                attempts += 1
        
        if random.random() < 0.7:
            center_cells = []
            for x in range(2, 8):
                for y in range(2, 8):
                    can_shoot, _ = opponent.can_shoot_at(x, y)
                    if can_shoot and (x, y) not in self.shots:
                        center_cells.append((x, y))
            
            if center_cells:
                best_cell = self.get_best_cell(center_cells, opponent)
                if best_cell:
                    return best_cell
        
        available_cells = []
        for x in range(self.grid_size):
            for y in range(self.grid_size):
                can_shoot, _ = opponent.can_shoot_at(x, y)
                if can_shoot and (x, y) not in self.shots:
                    available_cells.append((x, y))
        
        if available_cells:
            if self.hunting_mode and random.random() < 0.5:
                return random.choice(available_cells)
            else:
                return self.get_best_cell(available_cells, opponent)
        
        for x in range(self.grid_size):
            for y in range(self.grid_size):
                if (x, y) not in self.shots:
                    return (x, y)
        
        return random.randint(0, self.grid_size - 1), random.randint(0, self.grid_size - 1)
    
    def get_best_cell(self, cells, opponent):
        """Выбирает лучшую клетку для выстрела на основе эвристики"""
        if not cells:
            return None
        
        best_score = -1
        best_cell = cells[0]
        
        for x, y in cells:
            score = self.calculate_cell_score(x, y, opponent)
            if score > best_score:
                best_score = score
                best_cell = (x, y)
        
        return best_cell
    
    def calculate_cell_score(self, x, y, opponent):
        """Рассчитывает оценку клетки для выстрела"""
        score = 0
        
        directions = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        for dx, dy in directions:
            nx, ny = x + dx, y + dy
            if (0 <= nx < self.grid_size and 0 <= ny < self.grid_size):
                if (nx, ny) in opponent.shots and (nx, ny) not in opponent.missed_cells:
                    score += 3
        
        if (x + y) % 2 == 0:
            score += 1
        
        distance_from_center = abs(x - 4.5) + abs(y - 4.5)
        score += max(0, 5 - distance_from_center)
        
        return score
    
class GameSession:
    def __init__(self):
        self.player = Player("Player")
        self.ai = AIPlayer()
        self.ai.generate_ships()
        self.game_over = False
        self.winner = None
        self.is_player_turn = True  

    def setup_player_ships(self, ships_data):
        """Устанавливает корабли игрока"""
        self.player.ships = []
        for ship_data in ships_data:
            positions = [(pos['x'], pos['y']) for pos in ship_data['positions']]
            ship = Ship(ship_data['length'], positions)
            self.player.add_ship(ship)
    
    def player_fire(self, x, y):
        if not self.is_player_turn: 
            return {"error": "Сейчас ход противника"}
        
        can_shoot, reason = self.ai.can_shoot_at(x, y)
        if not can_shoot:
            return {"error": reason}
        
        result, ship = self.ai.receive_shot(x, y)
        
        if result == "invalid":
            return {"error": "Нельзя стрелять в эту клетку"}
        
        self.player.shots.add((x, y))
        
        response = {
            "player_shot": {
                "x": x,
                "y": y,
                "result": result,
                "ship_sunk": ship.is_sunk() if ship else False
            }
        }
        
        if ship and ship.is_sunk():
            surrounding_cells = ship.get_surrounding_cells()
            response["player_shot"]["surrounding_cells"] = [{"x": cx, "y": cy} for cx, cy in surrounding_cells]
        
        response["ai_ships"] = self.ai.get_ships_info()
        response["player_ships"] = self.player.get_ships_info()
        
        if self.ai.all_ships_sunk():
            self.game_over = True
            self.winner = "player"
            response["game_over"] = True
            response["winner"] = "player"
            return response
        
        player_continues = (result == "hit" and not (ship and ship.is_sunk()))
        
        if player_continues:
            self.is_player_turn = True
        else:
            self.is_player_turn = False  
            ai_x, ai_y, ai_result, ai_ship = self.ai.make_shot(self.player)
            
            response["ai_shot"] = {
                "x": ai_x,
                "y": ai_y,
                "result": ai_result,
                "ship_sunk": ai_ship.is_sunk() if ai_ship else False
            }
            
            if ai_ship and ai_ship.is_sunk():
                surrounding_cells = ai_ship.get_surrounding_cells()
                response["ai_shot"]["surrounding_cells"] = [{"x": cx, "y": cy} for cx, cy in surrounding_cells]
                
                self.player.missed_cells.update(surrounding_cells)
            
            response["player_ships"] = self.player.get_ships_info()
            
            if self.player.all_ships_sunk():
                self.game_over = True
                self.winner = "ai"
                response["game_over"] = True
                response["winner"] = "ai"
            
            self.is_player_turn = True
        
        return response
    
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/setup', methods=['POST'])
def setup_game():
    global current_game
    data = request.get_json()
    
    current_game = GameSession()
    current_game.setup_player_ships(data['ships'])
    
    ai_ships_info = current_game.ai.get_ships_info()
    player_ships_info = current_game.player.get_ships_info()
    
    return jsonify({
        "status": "success", 
        "message": "Игра началась!",
        "ai_ships": ai_ships_info,
        "player_ships": player_ships_info
    })

@app.route('/fire', methods=['POST'])
def fire():
    global current_game
    if not current_game:
        return jsonify({"error": "Игра не инициализирована"}), 400
    
    data = request.get_json()
    x = data['x']
    y = data['y']
    
    if current_game.game_over:
        return jsonify({"error": "Игра уже окончена"}), 400
    
    result = current_game.player_fire(x, y)
    
    return jsonify(result)

@app.route('/state', methods=['GET'])
def game_state():
    global current_game
    if not current_game:
        return jsonify({"error": "Игра не инициализирована"}), 400
    
    return jsonify({
        "game_over": current_game.game_over,
        "winner": current_game.winner,
        "player_ships": current_game.player.get_ships_info(),
        "ai_ships": current_game.ai.get_ships_info()
    })

if __name__ == '__main__':
    app.run(debug=True)