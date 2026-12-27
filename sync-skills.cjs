const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const script=fs.readFileSync('game.js','utf8'),style=fs.readFileSync('style.css','utf8');
if(!html.includes('<script>packet(')||!html.includes('id="manual"'))throw Error('Use the skills branch');
const result=html.replace(/<style>[\s\S]*?<\/style>/,()=>'<style>'+style+'</style>').replace(/<script>[\s\S]*?<\/script>/,()=>'<script>'+script+'</script>');
if(result!==html)fs.writeFileSync('index.html',result);
