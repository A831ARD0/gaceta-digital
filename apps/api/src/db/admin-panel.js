import { createInterface } from 'node:readline';
import { loadConfig } from '../config.js';
import { crearStore } from './index.js';
import { asegurarAdmin } from '../lib/cuentas.js';

// Rescate: crea o restablece una cuenta de administración del panel desde el servidor.
//   npm run panel:admin -- <usuario> ["Nombre completo"]
// Pide la contraseña sin mostrarla (o la lee de la entrada estándar si viene por tubería).

function pedirContrasena(pregunta) {
  return new Promise((resolver) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    if (process.stdin.isTTY) {
      process.stdout.write(pregunta);
      rl._writeToOutput = () => {};
    }
    rl.once('line', (linea) => {
      rl.close();
      if (process.stdin.isTTY) process.stdout.write('\n');
      resolver(linea);
    });
  });
}

const [usuario, nombre] = process.argv.slice(2);
if (!usuario) {
  console.error('Uso: npm run panel:admin -- <usuario> ["Nombre completo"]');
  process.exit(1);
}
const config = loadConfig();
if (!config.databaseUrl) {
  console.error('Define DATABASE_URL: sin base de datos las cuentas se perderían al terminar.');
  process.exit(1);
}
const store = await crearStore(config, { info() {}, warn: console.warn, error: console.error });
try {
  const contrasena = await pedirContrasena('Contraseña nueva: ');
  const { cuenta, creada } = await asegurarAdmin(store, { usuario, nombre, contrasena });
  console.log(`${creada ? 'Cuenta creada' : 'Cuenta restablecida'}: ${cuenta.usuario} (administración).`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await store.cerrar();
}
