const express = require('express');
const router = express.Router();
const store = require('../lib/project-store');

// Endpoint para carregar o jogo
router.get('/state', (req, res) => {
    const state = store.readData();
    res.json(state);
});

// Endpoint para salvar alterações no God Mode (In-Game Editor)
router.post('/state', (req, res) => {
    try {
        const newState = req.body;
        
        // Validação básica
        if (!newState || !newState.maps || !newState.player) {
            return res.status(400).json({ error: 'Estado inválido ou corrompido' });
        }

        store.writeData(newState);
        res.json({ success: true, message: 'Projeto salvo com sucesso!' });
    } catch (error) {
        res.status(500).json({ error: 'Erro interno ao salvar estado do projeto' });
    }
});

module.exports = router;