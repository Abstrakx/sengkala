import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import path from 'path';
import { parse } from '@babel/parser';

const EXPECTED_SPRITES = [
  'tuyul.jpg',
  'santet.jpg',
  'banaspati.jpg',
  'genderuwo.jpg',
  'ruwatan-seal.jpg',
  'gunungan-wayang.jpg',
  'pedupaan-kemenyan.jpg',
  'primbon-book.jpg',
  'batik-kawung-trim.jpg',
];

describe('Sengkala Phase 1 Foundation', () => {
  it('has all 9 Javanese pixel sprites in public/sprites', () => {
    for (const file of EXPECTED_SPRITES) {
      const fullPath = path.resolve(process.cwd(), 'public', 'sprites', file);
      expect(existsSync(fullPath), `Missing sprite: ${file}`).toBe(true);
    }
  });

  it('can parse JavaScript via @babel/parser', () => {
    const ast = parse("$('#bio').html(bio);", { sourceType: 'module' });
    expect(ast.program.body.length).toBe(1);
  });
});
