# Google Maps no Frotas

## Comportamento implementado

- Administradores com `tracking.view`: um mapa com todos os veículos no rastreamento e localização no perfil/modal do veículo. Atualizações de posições reutilizam a instância do mapa.
- No rastreamento, o mapa ocupa a área principal e a lista à direita tem busca e rolagem interna. No celular, a lista fica abaixo do mapa. A ação de localizar centraliza o veículo e abre suas informações.
- Os marcadores mostram um cartão ao passar o mouse; clicar ou tocar mantém o cartão aberto. O cartão apresenta as leituras disponíveis, o motorista do uso ativo e o horário da posição, com acesso ao veículo. `TrackPoint.iconUrl` permite substituir a placa por um ícone de imagem sem alterar essa interação.
- Motoristas: sem mapa ao vivo. Depois de concluir o checkout aparece o percurso daquele uso; também pode consultá-lo nos detalhes do próprio histórico.
- O percurso considera o intervalo entre check-in e checkout, mesmo quando atravessa a meia-noite. Dois usos no mesmo dia têm percursos separados.
- Posições vêm do histórico do Wialon, consultado em uma sessão separada. O primeiro acesso guarda os pontos disponíveis na base; os demais reutilizam esse histórico. Sem pontos suficientes, há uma mensagem explicativa; erros permitem tentar novamente.
- Interrupções de GPS superiores a 15 minutos deixam uma lacuna na linha. Não são calculadas rotas artificiais pelo Google.
- Sem chave, usa OpenStreetMap. Com chave, usa Google Maps. Uma chave inválida mostra erro de configuração.
- Nenhum comando de ignição é enviado. A integração permite somente as consultas explicitamente liberadas no serviço Wialon.

## Cadastro no Google Cloud

1. Acesse https://console.cloud.google.com/ e crie um projeto chamado **Depclean Frotas**.
2. Em **Faturamento**, vincule uma conta de faturamento ao projeto. A franquia mensal continua exigindo faturamento habilitado para produção.
3. Em **APIs e serviços → Biblioteca**, procure **Maps JavaScript API** e clique em **Ativar**. A implementação atual não precisa de Routes, Roads, Geocoding ou Places do Google para desenhar os trajetos GPS.
4. Em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**, crie a chave. Abra a chave e configure **Restrições do aplicativo → Sites**. Para o teste local adicione `http://127.0.0.1:3201/*` e `http://localhost:3201/*`. Em **Restrições de API**, selecione somente **Maps JavaScript API** e salve. Para produção, prefira outra chave limitada a `https://frotas.depcleanrs.com.br/*`.
5. Em **Google Maps Platform → Gerenciamento de mapas → Criar ID do mapa**, crie um ID do tipo **JavaScript**. Guarde esse ID, que é diferente da chave de API. Os marcadores avançados usam esse identificador.
6. No arquivo `.env.local` do frontend `crm-depclean`, adicione as duas variáveis abaixo. Preserve as demais variáveis existentes.

   ```dotenv
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=SUA_CHAVE_RESTRITA
   NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=SEU_ID_DO_MAPA
   ```

7. Reinicie o frontend. Para a base isolada local, em PowerShell dentro de `crm-depclean`:

   ```powershell
   $env:NEXT_PUBLIC_API_URL='http://127.0.0.1:3433/api/v1'
   pnpm exec next dev --hostname 0.0.0.0 -p 3201
   ```

8. Entre como administrador e abra `/frotas/rastreamento`. Confira a marca Google no mapa. Como motorista, abra `/frotas/historico` e **Ações → Ver detalhes** de um uso concluído. Se ocorrer erro, confira faturamento, API ativada, chave, domínios autorizados e ID do mapa. Restrições podem levar alguns minutos para propagar.
9. Em **Faturamento → Orçamentos e alertas**, configure avisos de consumo. Avisos de orçamento não interrompem automaticamente cobranças; configure também as cotas disponíveis na API conforme a necessidade.

As variáveis `NEXT_PUBLIC_*` entram no pacote do navegador. A proteção da chave de mapas web depende das restrições de sites e de API. Em produção, configure essas variáveis no ambiente de hospedagem antes de um novo build; alterar o arquivo local não muda a aplicação publicada.

## Custo para este uso

Tabela global consultada em 16/11/2026: **Dynamic Maps tem 10.000 carregamentos gratuitos por mês**; a primeira faixa excedente custa **US$ 7 por 1.000**. O uso da conta de faturamento é agregado. Dois administradores abrindo um mapa dez vezes ao dia durante 30 dias representam 600 carregamentos, aos quais se somam perfis, modais e mapas dos históricos/checkout dos motoristas. A quantidade de usuários não é a unidade de cobrança. Atualizar os marcadores de um mapa já aberto não cria outra instância.

## Demonstrações locais

O script `api-depclean/scripts/simulate-fleet-usage.cjs` executa quatro ciclos pelos serviços reais de check-in e checkout, usando leituras sintéticas e somente o MongoDB local `127.0.0.1:27019/test`, com validação da identidade do ambiente de demonstração. Não instancia o transporte Wialon. Os usos ficam marcados como **Simulação**, com percurso de demonstração e uma ocorrência de retorno. Os registros são idempotentes pela chave `fleet-route-demo-v1-*`.

Esses trajetos ilustram a interface; não comprovam deslocamentos reais nem seguem necessariamente as vias. Os usos reais usam pontos do rastreador e o vínculo com a unidade salvo no check-in. Usos antigos sem esse vínculo mostram uma explicação em vez de arriscar consultar o veículo errado.

## Referências

- https://developers.google.com/maps/documentation/javascript/get-api-key
- https://developers.google.com/maps/documentation/javascript/map-ids/mapid-over
- https://developers.google.com/maps/api-security-best-practices
- https://developers.google.com/maps/billing-and-pricing/pricing
- https://developers.google.com/maps/billing-and-pricing/manage-costs
- https://help.wialon.com/en/api/user-guide/api-reference/messages/load_interval
- https://help.wialon.com/en/api/user-guide/api-reference/messages/get_messages
