# Clube Fidelidade – Pedro Du Corte

Cartão digital de fidelidade com Firebase Hosting, Firestore e Authentication.

- Cliente: https://pedro-du-corte.firebaseapp.com/
- Administrador: https://pedro-du-corte.firebaseapp.com/?admin=1
- Testes locais: `node test.mjs`
- Publicação automática da interface: GitHub Actions após configurar o secret `FIREBASE_SERVICE_ACCOUNT_PEDRO_DU_CORTE` pelo comando oficial `firebase init hosting:github`.
- As regras do Firestore são publicadas separadamente, após revisão. 

Este repositório contém apenas código do aplicativo. Dados de clientes ficam no Firestore. Não inclua senhas, credenciais de conta de serviço ou exportações do banco de dados no GitHub.

## Planos mensais
Crie planos no painel administrativo, informe o valor, quantidade e serviço, vincule um plano ao cliente, confirme o pagamento e registre usos. O período termina no mesmo dia do mês seguinte (ajustado ao último dia do mês quando necessário); a data final é exclusiva. Não há cobrança automática. Cada plano pode gerar carimbos de fidelidade opcionalmente. O preço permanece no cadastro privado do cliente, e as condições contratadas não são alteradas quando o catálogo é editado.
