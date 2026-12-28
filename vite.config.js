import { defineConfig } from 'vite';

// Göreli yollar sayesinde site hem /hobi-takip/ altında hem de kök adreste çalışır.
export default defineConfig({ base: './' });
