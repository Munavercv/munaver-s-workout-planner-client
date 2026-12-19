/** Web app manifest: lets the app be installed to the home screen and open full-screen. */
export default function manifest() {
  return {
    id: '/today',
    name: 'Planner: workout tracker',
    short_name: 'Planner',
    description: "Today's workout, daily check-off, streaks and exercise demos.",
    start_url: '/today',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    categories: ['health', 'fitness', 'lifestyle'],
    icons: [
      { src: '/pwa-icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Today', url: '/today' },
      { name: 'History', url: '/history' },
    ],
  };
}
