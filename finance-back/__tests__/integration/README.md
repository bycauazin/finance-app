# Testes de integração

[global-setup.js](global-setup.js) aplica migrações ao banco dedicado `TEST_DATABASE_URL`. [telegram.test.js](telegram.test.js) testa o webhook e a persistência de desejos com uma API do Telegram simulada. Execute `npm run test:integration` em [finance-back](../../README.md).
