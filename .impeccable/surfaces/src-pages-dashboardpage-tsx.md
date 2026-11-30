---
version: 1
slug: "src-pages-dashboardpage-tsx"
primary_target: "src/pages/DashboardPage.tsx"
related_targets: ["src/components/AppLayout.tsx","src/components/Sidebar.tsx","src/index.css","tailwind.config.ts"]
---

# Painel e casca do app (repaginação "Ladrilho hidráulico")

Escopo: a casca de todas as telas internas (menu lateral, barra de cima, cabeçalho de página, componentes base) e o Painel (`/`), que é a primeira tela. Modo: **Operate**.

Público e tarefa: recepção no computador do balcão (uso principal), equipe no celular (limpeza, manutenção) e gestão remota. Tarefas que precisam de menos cliques (Gustavo, 26/11/2026): **nova reserva** e **check-in/check-out**. O que soaria errado: cara de modelo pronto, ficar mais difícil de aprender, perder informação que hoje aparece. Tudo pode mudar no visual, menos a logo e o nome do hotel.

Restrições: telas leem da cópia local (offline); ações offline vêm de `src/offline/actions.ts`; ações só-online continuam desativadas com "Precisa de internet"; menu mantém os mesmos itens, grupos e regras de papel; controles continuam os padrões (botões, campos, selects, abas, tabelas).

Direção escolhida: Ladrilho hidráulico (pick do Impeccable, escolhida pelo Gustavo em 26/11/2026). Momento memorável: o quadro de quartos como um piso de ladrilhos, em que o desenho de cada ladrilho diz a situação do quarto.

Decisões em aberto: as funções novas que o Gustavo vai listar depois.

## Direction contract

THESIS: O hotel visto como o piso da própria casa: cada quarto é um ladrilho hidráulico e o desenho dele conta a situação. Recusa o painel genérico de cartões de indicador com sombra e a grade de quadradinhos com bolinha colorida.

OWN-WORLD: Chão de cimento fosco frio (#ecedea) com superfícies de cimento claro; verde ladrilho (#1e4a43) como casca do menu e cor de ação; menta de cimento (#6fbfa0) para livre; ocre (#c9952e) para limpeza; óxido (#a9432f) para atraso, manutenção e exclusão; rejunte (#c5c8c2) como única linha divisória. Cantos retos ou quase retos, nada de sombra de cartão; separação por rejunte. Tipo: Archivo, largo e pesado nos títulos e números, normal no texto. Barra de ladrilho decorado como marca no topo do menu e entre andares.

STORY: Quem abre o sistema vê o dia: quantos chegam, saem, estão atrasados, livres e em limpeza; faz check-in ou check-out ali mesmo, na linha da pessoa; enxerga o hotel inteiro no piso e, ao tocar num ladrilho, age naquele quarto. Nova reserva sai de qualquer tela.

FIRST VIEWPORT: Menu verde ladrilho à esquerda com a barra decorada no topo e a logo; barra de cima com busca, situação da conexão, botão "Nova reserva" e usuário. À esquerda do conteúdo: data do dia em Archivo largo, faixa de números do dia separada por rejunte e a lista "Movimento de hoje", cada linha com o número do quarto em ladrilho e o botão de check-in ou check-out. À direita: o piso de quartos, ladrilho com ladrilho, com legenda de desenhos.

FORM: Ladrilho hidráulico, posição 1 da minha lista ordenada (escolhida como IMPECCABLE'S PICK; o sorteio indicou a posição 5). seed:98872c0f5a992c74

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
