const express = require('express');
const path = require('path');
const apiRoutes = require('./routes/api');
const pagesRouter = require('./routes/main');

const app = express();

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ limit: '25mb', extended: true }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', apiRoutes);
app.use('/', pagesRouter);

process.on('uncaughtException', (err) => {
    console.error('ERRO CRÍTICO NÃO TRATADO:', err);
});

const PORT = process.env.PORT || 3500;
app.listen(PORT, () => {
    console.log(`God Mode Engine rodando em http://localhost:${PORT}`);
});