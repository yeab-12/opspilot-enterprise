import { server } from '../build/server.mjs';

export default function handler(request, response) {
  const requestUrl = new URL(request.url ?? '/', 'http://localhost');
  const apiPath = requestUrl.searchParams.get('__api_path');

  if (apiPath !== null) {
    const encodedPath = apiPath.split('/').map(encodeURIComponent).join('/');
    requestUrl.pathname = `/api/v1/${encodedPath}`;
    requestUrl.searchParams.delete('__api_path');
    request.url = `${requestUrl.pathname}${requestUrl.search}`;
  }

  server.emit('request', request, response);
}
