// Carrega variáveis de ambiente do arquivo .env
import dotenv from 'dotenv';
dotenv.config();

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

import express from 'express';
const router = express.Router();

export default (BlogService) => {

  // Rota para servir o uploader
  router.get('/admin/image-uploader', (req, res) => {
      const htmlPath = path.join(__dirname, '../admin/image-uploader.html');
      if (fs.existsSync(htmlPath)) {
          res.sendFile(htmlPath);
      } else {
          res.status(404).send('Uploader não encontrado');
      }
  });

  // Rota para servir a navegação de troca de artigo
  router.get('/admin/article-picker', (req, res) => {
      const htmlPath = path.join(__dirname, '../admin/article-picker.html');
      if (fs.existsSync(htmlPath)) {
          res.sendFile(htmlPath);
      } else {
          res.status(404).send('Navegação de artigos não encontrada');
      }
  });

  return router;
};