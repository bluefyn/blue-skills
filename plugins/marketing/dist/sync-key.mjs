import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);
import{b as E,d as n}from"./chunks/chunk-SAUCS7O5.mjs";import"./chunks/chunk-VYISMYPH.mjs";import{existsSync as s,readFileSync as i}from"node:fs";var e=process.env.CLAUDE_PLUGIN_OPTION_ELEVENLABS_API_KEY?.trim(),o=s(E)?i(E,"utf8"):"";e&&!o.includes(`ELEVENLABS_API_KEY=${e}
`)&&n(e);
