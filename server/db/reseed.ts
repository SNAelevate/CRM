import { migrate } from './index.ts';
import { seed } from './seed.ts';

migrate();
seed();
console.log('✔ SMB Connect demo data rebuilt');
