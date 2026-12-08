'use strict';
// register() starts its own loader worker; do not recursively install preloads.
if (!require('node:worker_threads').isMainThread) return;
// Local browser preflight only. This read-only public-catalog fixture is loaded
// from RUNNER_TEMP, never copied into the built release or used in production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const zlib = require('node:zlib');
assert.equal(process.env.AIS_PHONE_PREFLIGHT_FIXTURE, '1');
assert(process.argv.includes('127.0.0.1'), 'Fixture server must bind loopback');
const snapshot = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.env.AIS_PUBLIC_SITEMAP)));
const rows = [...new Map([...snapshot.home.flat(), ...snapshot.parts.flatMap(p => p.products)].map(p => [String(p.id), p])).values()];
assert(rows.length >= 10);
const document = row => ({ id: row?.id, exists: !!row, data: () => row && { ...row } });
const forbidden = () => { throw Error('Local phone preflight fixture forbids database writes'); };
function collection(name) {
  assert.equal(name, 'Parts', 'Only public Parts reads are supported by this fixture');
  function query(selected = rows) {
    return {
      doc: id => ({ get: async () => document(rows.find(row => String(row.id) === String(id))), set: forbidden, update: forbidden, delete: forbidden }),
      where: (field, op, value) => {
        assert.equal(op, '==', 'Unexpected fixture query');
        return query(selected.filter(row => row[field] === value));
      },
      orderBy: () => query(selected), select: () => query(selected), limit: n => query(selected.slice(0, n)),
      get: async () => ({ empty: !selected.length, docs: selected.map(document), size: selected.length }),
      add: forbidden,
    };
  }
  return query();
}
const db = { collection, batch: forbidden, runTransaction: forbidden };
const adminApp = Object.freeze({ name: 'AIS_LOCAL_PUBLIC_CATALOG_FIXTURE' });
const fixtureSymbol = 'ais.phone.browser-preflight.fixture';
globalThis[Symbol.for(fixtureSymbol)] = { db, adminApp, forbidden };
// Next emits dynamic ESM imports for firebase-admin. A CommonJS _load hook alone
// does not intercept these, so provide both module formats without touching
// the source, node_modules, or compiled release files.
const esm = {
  'firebase-admin/app': 'export const getApps=()=>[f.adminApp], initializeApp=f.forbidden, cert=f.forbidden;',
  'firebase-admin/firestore': 'export const getFirestore=()=>f.db, FieldPath={documentId:()=>"__name__"}, FieldValue=new Proxy({}, {get:()=>f.forbidden}), Timestamp={fromMillis:f.forbidden};',
  'firebase-admin/storage': 'export const getStorage=f.forbidden;',
};
assert.equal(typeof Module.register, 'function', 'Node module registration required');
const loader = `const modules=${JSON.stringify(esm)};
export function resolve(specifier, context, nextResolve) {
  if (Object.hasOwn(modules, specifier)) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('const f=globalThis[Symbol.for(${JSON.stringify(fixtureSymbol)})];' + modules[specifier]) };
  return nextResolve(specifier, context);
}`;
Module.register('data:text/javascript,' + encodeURIComponent(loader));
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'firebase-admin/app') return { getApps: () => [adminApp], initializeApp: forbidden, cert: forbidden };
  if (request === 'firebase-admin/firestore') return { getFirestore: () => db, FieldPath: { documentId: () => '__name__' } };
  if (request === 'firebase-admin/storage') return { getStorage: forbidden };
  return originalLoad.apply(this, arguments);
};
console.log(JSON.stringify({ localOnly: true, fixture: 'read-only public catalog snapshot', products: rows.length, productionDataVerified: false }));
