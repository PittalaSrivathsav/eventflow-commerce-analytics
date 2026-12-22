import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string }) => void;
            error_callback?: (err: { type?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

export function GoogleAuthButton({ label = 'Continue with Google' }: { label?: string }) {
  const { googleLogin } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  useEffect(() => {
    if (document.getElementById('google-gsi-script')) return;
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, []);

  const handleGoogleClick = () => {
    if (!clientId || clientId.includes('your-google-oauth-client-id')) {
      addToast(
        'Google OAuth is ready! Set VITE_GOOGLE_CLIENT_ID in eventflow/frontend/.env and GOOGLE_CLIENT_ID in backend/.env.',
        'info'
      );
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      addToast('Google Sign-In script is still loading. Please try again in a moment.', 'info');
      return;
    }

    setLoading(true);
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      error_callback: () => {
        setLoading(false);
        addToast('Google Sign-In popup was closed or blocked.', 'info');
      },
      callback: async (response) => {
        if (response.error || !response.access_token) {
          setLoading(false);
          addToast('Google Sign-In was canceled or failed.', 'error');
          return;
        }
        try {
          await googleLogin({ access_token: response.access_token });
          addToast('Signed in with Google!', 'success');
          navigate('/dashboard');
        } catch (err: any) {
          addToast(err.message || 'Google authentication failed.', 'error');
        } finally {
          setLoading(false);
        }
      },
    });
    client.requestAccessToken();
  };

  return (
    <button
      type="button"
      onClick={handleGoogleClick}
      disabled={loading}
      className="w-full inline-flex items-center justify-center gap-2.5 bg-white hover:bg-[#F8FAFC] text-[#0F172A] font-medium text-sm px-4 py-2.5 rounded-full border border-[#E2E8F0] shadow-sm transition-colors disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>{label}</span>
    </button>
  );
}
