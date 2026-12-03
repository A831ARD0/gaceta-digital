import { verifyToken } from './token.js';

// Devuelve el usuario si la petición trae un token válido; si no, null.
// Leer nunca requiere sesión: esto solo identifica a quien ya la tiene.
// Sin clave configurada, la lectura identificada está desactivada: todo cuenta como anónimo.
export function readUser(request, secret) {
  if (!secret) return null;
  const header = request.headers.authorization ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  return verifyToken(match[1], secret);
}
