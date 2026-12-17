import { registerHooks } from 'node:module';
import { globSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Each scenario gets an isolated game store. Resolve Vite-style TS imports under Node.
if (process.argv[2]) {
  registerHooks({
    resolve(specifier, context, next) {
      try { return next(specifier, context); }
      catch (error) {
        if (!specifier.startsWith('.') || error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
        return next(specifier + '.ts', context);
      }
    }
  });
  await import('./' + process.argv[2]);
} else {
  for (const file of globSync('verify-*.ts', {cwd: import.meta.dirname})) {
    console.log(file);
    const result = spawnSync(process.execPath, [process.argv[1], file], {stdio:'inherit'});
    if (result.error) throw result.error;
    if (result.status !== 0) process.exitCode = 1;
  }
}
