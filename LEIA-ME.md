# Meu Closet 👚✨

Closet virtual da Barbara: avatar 3D com as suas medidas, fotos das peças com fundo recortado,
lavanderia (brancas / pretas / coloridas / delicadas), looks e planejamento da semana.

Tudo funciona **no próprio aparelho** (sem servidor, sem conta). Os dados ficam guardados no navegador
(IndexedDB). Use **⚙️ → Fazer backup** de vez em quando.

## Como publicar (igual ao app de esmaltes)

1. No GitHub, crie um repositório novo chamado `meu-closet` (público).
2. Envie **todo o conteúdo desta pasta** para ele (arrastar e soltar no site do GitHub funciona).
3. Em *Settings → Pages*, escolha a branch `main` e a pasta `/ (root)`.
4. Abra `https://barbaramiranda113-max.github.io/meu-closet/` no celular.
5. Menu do navegador → **Adicionar à tela inicial** (Chrome/Android) ou *Compartilhar → Adicionar à Tela de Início* (iPhone/Safari).

## Testar no computador

```
cd meu-closet
python3 -m http.server 8000
```
e abrir http://localhost:8000

## Estrutura

- `index.html`, `styles.css` — telas
- `js/app.js` — closet, looks, lavanderia, semana, backup
- `js/avatar.js` — avatar 3D (three.js, em `vendor/`) gerado a partir das medidas
- `js/cutout.js` — recorte de fundo das fotos (no aparelho; o botão "Recorte com IA" precisa de internet)
- `js/db.js` — banco local e backup
- `sw.js`, `manifest.webmanifest`, `icons/` — instalação como app e uso offline

## No celular
- Abra o link no Chrome (Android) ou no Safari (iPhone) e use **Adicionar à tela inicial** (no Chrome também aparece o botão "Instalar" no topo do Closet).
- O **+** do Closet abre a câmera ou a galeria. Peças em cima da cama ou do chão, de frente e com boa luz, recortam melhor.
- Na aba Looks o bonequinho fica fixo no topo enquanto você escolhe as peças.
- O botão voltar do Android fecha as janelas.
- Backup: ⚙️ → "Fazer backup" abre o menu de compartilhar (salve no Drive ou em Arquivos).
