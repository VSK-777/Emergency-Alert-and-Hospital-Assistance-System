import { spawn } from 'node:child_process';
import path from 'node:path';

const [, , command = 'build', portal = 'unified'] = process.argv;
const validPortals = new Set(['unified', 'citizen', 'hospital', 'admin']);
if (!validPortals.has(portal)) {
  console.error(`Unknown portal "${portal}". Expected: unified | citizen | hospital | admin.`);
  process.exit(1);
}

const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');

const args = [viteBin];
if (command === 'build') {
  args.push('build', '--outDir', portal === 'unified' ? 'dist' : `dist-${portal}`);
} else if (command === 'preview') {
  args.push('preview', '--outDir', portal === 'unified' ? 'dist' : `dist-${portal}`);
} else {
  const portByPortal = {
    unified: '5173',
    citizen: '5173',
    hospital: '5174',
    admin: '5175',
  };
  args.push('--port', portByPortal[portal]);
}

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  shell: false,
  env: {
    ...process.env,
    VITE_PORTAL: portal,
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
