const express = require('express');

const router = express.Router();

router.get('/', (req, res) => {
  res.redirect('/engine');
});

router.get('/engine', (req, res) => {
  res.render('engine', {
    title: 'In-Game Editor',
    initialMode: 'build'
  });
});

router.get('/play', (req, res) => {
  res.render('play', {
    title: 'Jogar',
    initialMode: 'play'
  });
});

module.exports = router;