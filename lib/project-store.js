// DENTRO DO lib/project-store.js
const fs = require('fs');
const path = require('path');

// Vai salvar o estado do jogo num arquivo chamado "game-state.json" na raiz do projeto
const dataPath = path.join(__dirname, '../game-state.json');

module.exports = {
    readData: () => {
        try {
            // Verifica se o arquivo físico existe
            if (fs.existsSync(dataPath)) {
                const raw = fs.readFileSync(dataPath, 'utf-8');
                return JSON.parse(raw);
            }
        } catch (err) {
            console.error("Erro ao ler game-state.json:", err);
        }
        
        // Se o arquivo não existir (primeira vez rodando), retorna um estado vazio básico
        return {
            sprites: {},
            maps: [{ id: 'main', width: 800, height: 600, entities: [] }],
            currentMapId: 'main',
            player: { x: 100, y: 100, w: 48, h: 48, speed: 200, will: 100, maxWill: 100 },
            inventory: { keyItems: [] }
        };
    },

    writeData: (newState) => {
        try {
            // Escreve os dados FISICAMENTE no disco
            fs.writeFileSync(dataPath, JSON.stringify(newState, null, 2), 'utf-8');
        } catch (err) {
            console.error("Erro ao salvar game-state.json:", err);
            throw err;
        }
    }
};