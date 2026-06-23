# Reembolso LEPES / AVANÇAR

Aplicativo mobile para solicitação de reembolso de despesas da **AVANÇAR - Associação de Estudos em Políticas Sociais**.

## Funcionalidades

- Preenchimento de formulário de reembolso
- Categorização de despesas (viagens, materiais de campo, etc.)
- Cálculo automático do total
- Anexo de comprovantes (fotos)
- Assinatura digital do solicitante
- Geração de PDF e envio por e-mail

## Tecnologias

- React Native / Expo SDK 54
- expo-print
- expo-mail-composer
- react-native-signature-canvas
- AsyncStorage

## Como rodar

```bash
npm install
npx expo start
```

## Build

```bash
npx eas-cli build --platform android --profile preview
```

## Desenvolvido por

Carlos Cornélio — Ribeirão Preto, SP
