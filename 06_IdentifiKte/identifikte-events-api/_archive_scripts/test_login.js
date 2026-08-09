async function run() {
  try {
    const loginRes = await fetch('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'guzman.brian@proton.me', password: 'Arepill0#' })
    });
    const loginData = await loginRes.json();
    console.log('Login res:', loginData.success);
    if (!loginData.success) {
      console.error(loginData);
      return;
    }
    const token = loginData.data.accessToken;
    console.log('Token:', token.substring(0, 10));
    
    const eventsRes = await fetch('http://localhost:3000/api/superadmin/events', {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const eventsData = await eventsRes.json();
    console.log('Events res status:', eventsRes.status);
    console.log('Events res payload:', eventsData);
  } catch (e) {
    console.error('Error:', e);
  }
}
run();
