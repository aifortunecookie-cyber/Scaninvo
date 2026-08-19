import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.scaninvo.app',
  appName: 'Scaninvo',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  cordova: {
    preferences: {
      URL_SCHEME: 'scaninvo',
      ANDROID_SCHEME: 'https',
      ANDROID_HOST: 'app.scaninvo.com',
      ANDROID_PATHPREFIX: '/'
    }
  },
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email'],
      clientId: '63834002021-pegs0p2pk8tf9u613hqpr5k5n2nq7p1u.apps.googleusercontent.com',
      iosClientId: '63834002021-l08jteuba9707f35b42t83mgf6hcteef.apps.googleusercontent.com',
      forceCodeForRefreshToken: true
    }
  }
};

export default config;
