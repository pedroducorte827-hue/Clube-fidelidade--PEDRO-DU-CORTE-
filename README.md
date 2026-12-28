# Clube Fidelidade – Pedro Du Corte

Cartão digital de fidelidade com Firebase Hosting, Firestore e Authentication.

- Cliente: https://pedro-du-corte.firebaseapp.com/
- Administrador: https://pedro-du-corte.firebaseapp.com/?admin=1
- Testes locais: `node test.mjs`
- Publicação automática da interface: GitHub Actions após configurar o secret `FIREBASE_SERVICE_ACCOUNT_PEDRO_DU_CORTE` pelo comando oficial `firebase init hosting:github`.
- As regras do Firestore são publicadas separadamente, após revisão. 

Este repositório contém apenas código do aplicativo. Dados de clientes ficam no Firestore. Não inclua senhas, credenciais de conta de serviço ou exportações do banco de dados no GitHub.
