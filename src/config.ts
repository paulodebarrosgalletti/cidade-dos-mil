export const CONFIG = {
  titulo: 'Cidade dos Mil',
  assinatura: 'Paulo Galletti',
  canal: 'Laboratório',
  marcoInscritos: '1.000',
  seed: 1000,
  // deixe vazio até ter um link real (ex.: convite do Discord)
  linkComunidade: '',
  /** Inscritos ao vivo (YouTube Data API v3). Deixe vazio para mostrar só o marco 1.000.
   *  A chave fica visível no site: restrinja por site (HTTP referrer) e à YouTube Data API no Google Cloud. */
  youtube: {
    apiKey: import.meta.env.VITE_YT_API_KEY ?? '',
    channelId: import.meta.env.VITE_YT_CHANNEL_ID ?? '',
    intervaloMinutos: 5,
  },
  /** Multiplayer (Supabase Realtime). A chave publishable é pública por natureza; a secret NUNCA entra aqui. */
  online: {
    url: 'https://sjqyqqrjjlcrsjtrdslj.supabase.co',
    anonKey: 'sb_publishable_jffpKh725ykwgBnDwoTgSw_VTLUzCNE',
  },
  cores: {
    limao: '#a3e635',
    petroleo: '#1f5f66',
    creme: '#f3e6c8',
    terracota: '#c8643c',
  },
  mensagem: {
    titulo: 'Hoje é meu aniversário, mas esse presente é de vocês.',
    texto: [
      'Cada casa representa alguém que faz parte dessa caminhada. Muito obrigado por acompanharem os vídeos, pelas ideias e por fazerem parte da nossa comunidade.',
      'A cidade é nossa!',
    ],
    autor: '— Paulo Galletti',
  },
};
