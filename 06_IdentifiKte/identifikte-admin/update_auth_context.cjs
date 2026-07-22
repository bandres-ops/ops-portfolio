const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\context\\AuthContext.jsx';
let content = fs.readFileSync(file, 'utf8');

// Update logout
const oldLogout = `    const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout', {});
    } catch (error) {
      console.error(error);
    }
    clearAccessToken();
    setUser(null);
  }, []);`;

const newLogout = `    const logout = useCallback(async (broadcast = true) => {
    try {
      await api.post('/api/auth/logout', {});
    } catch (error) {
      console.error(error);
    }
    clearAccessToken();
    localStorage.clear();
    sessionStorage.clear();
    
    if (broadcast) {
      try {
        const channel = new BroadcastChannel('identifikte_session');
        channel.postMessage({ type: 'LOGOUT' });
        channel.close();
      } catch (e) {
        // Ignore BroadcastChannel errors in unsupported environments
      }
    }
    
    window.location.href = '/login';
  }, []);`;

// If exact match fails, use a fallback replace
if (content.includes(oldLogout)) {
  content = content.replace(oldLogout, newLogout);
} else {
  // Regex fallback
  content = content.replace(/const logout = useCallback[\s\S]*?setUser\(null\);\n  \}, \[\]\);/m, newLogout);
}

// Add the BroadcastChannel listener inside AuthProvider
const useAuthHook = "  const contextValue = useMemo(";
const crossTabListener = `
  useEffect(() => {
    let channel;
    try {
      channel = new BroadcastChannel('identifikte_session');
      channel.onmessage = (event) => {
        if (event.data.type === 'LOGOUT') {
          clearAccessToken();
          localStorage.clear();
          sessionStorage.clear();
          window.location.href = '/login';
        }
      };
    } catch (e) {
      // Ignore
    }
    return () => channel?.close();
  }, []);

  const contextValue = useMemo(`;

content = content.replace(useAuthHook, crossTabListener);

fs.writeFileSync(file, content, 'utf8');
console.log("Updated AuthContext.jsx for logout synchronization");
