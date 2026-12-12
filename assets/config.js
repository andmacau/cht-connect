// CHT Connect config. The anon key is a public, browser-safe key; access is controlled by Row Level Security.
window.CHT_CONNECT_CONFIG = {
  VERSION: '1.6',
  SUPABASE_URL: 'https://fhobnqrxyhxpgabbadqy.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZob2JucXJ4eWh4cGdhYmJhZHF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNDUyNjAsImV4cCI6MjExMjYyMTI2MH0.uoRbefK3KxmGtfIic3vAwadWOzJp0qLkipiSYCX_Axs',
  LOGO_URL: 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_web_land.svg',
  // Live video: STUN finds a direct route between host and viewer. Add a TURN server here for strict networks.
  ICE_SERVERS: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
  LOGO_WHITE_URL: 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_wht.svg',
}
