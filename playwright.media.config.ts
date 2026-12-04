import{defineConfig}from'@playwright/test';import base from'./playwright.pwa.config.ts';
export default defineConfig({...base,testDir:'./tests/media'});
