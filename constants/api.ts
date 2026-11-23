import { Platform } from 'react-native';
import { ANDROID_API_URL, IOS_API_URL } from './env';

export const API_URL =
  Platform.OS === 'android' ? ANDROID_API_URL : IOS_API_URL;

export const SOCKET_ORIGIN = API_URL.replace(/\/api\/?$/, '').replace(
  /\/+$/,
  '',
);
export const SOCKET_PATH = '/api/socket.io';

// Distributed builds must use the production HTTPS API.
export const ALLOW_INSECURE_API = false;
