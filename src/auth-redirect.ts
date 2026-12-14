// Página aberta no popup de login da Microsoft: devolve a resposta para a janela principal.
import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

broadcastResponseToMainFrame().catch((error: unknown) => {
  console.error('Falha ao concluir o login da Microsoft', error)
})
