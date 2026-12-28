// ==========================================================================
// DEVARENA - SCÈNE VIVANTE AWS : UN PETIT AWS SIMULÉ
// Un shell minimal (tubes, variables, $(…), <(…), for, &&), l'AWS CLI et une trentaine de services, écrits à la main.
// Rien ne sort du navigateur. Ce qui n'est pas simulé lève `Unsure` : la page garde la vraie sortie et ne propose pas l'essai.
// Les formes de réponse ont été comparées à l'AWS CLI face à l'émulateur « moto ». Quand moto s'écarte du vrai AWS
// (limites d'un groupe Auto Scaling, zones d'un répartiteur, réponse PENDING de Route 53...), on suit la documentation d'AWS.
//
// État : { files: { chemin: texte }, dirs: [], vars: { NOM: valeur }, r: { 'bk:nom': {...} }, t: secondes écoulées, n: compteur d'identifiants }
//   Dans r : us utilisateur, gr groupe, po politique, ro rôle, bk bucket, vp VPC, sn sous-réseau, ig passerelle, rt routes, sg groupe de
//   sécurité, in instance, vo volume, sp instantané, lt modèle de lancement, tb table, qu file, to sujet, lg journaux, pa paramètre,
//   se secret, ky clé, st pile, zo zone, me métrique, al alarme, tg groupe cible, lb répartiteur, fn fonction, as Auto Scaling, cl cluster, td tâche.
// run(cmd, état) → { state, out, acts, sure, why, exact, code }. acts : le récit, action par action, avec l'état après chacune.
// Dépend de scene-aws-text.js.
// ==========================================================================

const AwsSim = (() => {
  const X = AwsText, { unsure, Unsure, isObj } = X;
  const ACC = '123456789012', REGION = 'eu-west-3', WHEN = '2026-12-10T10:00:00+00:00', KEY = 'AKIAIOSFODNN7EXAMPLE', HOST = 'http://127.0.0.1:5000';
  const GLOBAL = ['us', 'gr', 'po', 'ro', 'bk', 'zo'];
  const copy = v => JSON.parse(JSON.stringify(v));
  const bytes = s => new TextEncoder().encode(s).length;
  const camel = s => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
  const b64 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', b = [...new TextEncoder().encode(s)]; let o = ''; for (let i = 0; i < b.length; i += 3) { const n = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); o += A[n >> 18] + A[n >> 12 & 63] + (i + 1 < b.length ? A[n >> 6 & 63] : '=') + (i + 2 < b.length ? A[n & 63] : '='); } return o; };
  const unb64 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', b = []; for (let i = 0; i + 3 < s.length; i += 4) { const q = [0, 1, 2, 3].map(k => Math.max(0, A.indexOf(s[i + k]))), n = q[0] << 18 | q[1] << 12 | q[2] << 6 | q[3]; b.push(n >> 16, ...(s[i + 2] === '=' ? [] : [n >> 8 & 255]), ...(s[i + 3] === '=' ? [] : [n & 255])); } return new TextDecoder().decode(new Uint8Array(b)); };
  // Refus d'AWS : code et message de l'API
  class Refus extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  class Usage extends Error {}
  const fail = (code, msg) => { throw new Refus(code, msg); };

  // Identifiants : tirés de la leçon quand elle les montre (S.seed), sinon fabriqués, toujours les mêmes
  const SHAPE = { vpc: ['vpc-', 17], subnet: ['subnet-', 17], igw: ['igw-', 17], rtb: ['rtb-', 17], sg: ['sg-', 17], sgr: ['sgr-', 17], i: ['i-', 17], vol: ['vol-', 17], snap: ['snap-', 17], lt: ['lt-', 17], assoc: ['rtbassoc-', 17], arn: ['', 16], uuid: ['', 32], uid: ['', 20], zone: ['Z', 13], hash: ['', 40] };
  function mint(S, kind) {
    const seed = S.seed && S.seed[kind];
    if (seed && seed.length) return seed.shift();
    const [head, n] = SHAPE[kind]; let h = 2166136261 ^ (S.n = (S.n || 0) + 1), s = '';
    for (const c of kind) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    while (s.length < n) { h = Math.imul(h ^ h >>> 13, 1540483477) ^ s.length; s += (h >>> 0).toString(16).padStart(8, '0'); }
    s = s.slice(0, n);
    return head + (kind === 'uuid' ? `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-a${s.slice(17, 20)}-${s.slice(20)}` : kind === 'zone' ? s.toUpperCase() : s);
  }

  // --- Adresses ---
  const ipn = a => a.split('.').reduce((n, x) => n * 256 + Number(x), 0), nip = n => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join('.');
  const cidr = c => { const [a, l] = c.split('/'), size = 2 ** (32 - l), lo = Math.floor(ipn(a) / size) * size; return { lo, hi: lo + size - 1, len: Number(l), size }; };
  const within = (a, b) => cidr(a).lo >= cidr(b).lo && cidr(a).hi <= cidr(b).hi, overlap = (a, b) => cidr(a).lo <= cidr(b).hi && cidr(b).lo <= cidr(a).hi;

  // --- Politiques IAM : refus par défaut, Allow autorise, Deny l'emporte ---
  const glob = (p, s) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(s);
  function decide(docs, action, resource, ctx = {}) {
    let allow = false, deny = false;
    docs.forEach(d => [].concat(d.Statement).forEach(s => {
      if (![].concat(s.Action || []).some(a => glob(a, action))) return;
      if (s.Resource && ![].concat(s.Resource).some(r => glob(r, resource))) return;
      const b = s.Condition && s.Condition.Bool || {};
      if (Object.entries(b).some(([k, v]) => String(ctx[k]) !== String(v))) return;
      if (s.Effect === 'Deny') deny = true; else allow = true;
    }));
    return deny ? 'explicitDeny' : allow ? 'allowed' : 'implicitDeny';
  }

  // --- Les opérations. O['service opération'] = { need: options obligatoires, f: c => réponse } ---
  const O = {};
  const op = (name, need, f) => { O[name] = { need: need ? need.split(' ') : [], f }; };
  const arn = (svc, what, global) => `arn:aws:${svc}:${global ? '' : REGION}:${global === 2 ? '' : ACC}:${what}`;
  const tagsOf = r => (r.tags || []).map(([Key, Value]) => ({ Key, Value })), toTags = l => (l || []).map(t => [t.Key, t.Value]);

  // Identité et droits
  const user = (n, u) => ({ Path: '/', UserName: n, UserId: u.id, Arn: arn('iam', 'user/' + n, 1), CreateDate: WHEN });
  const role = (n, r) => ({ Path: '/', RoleName: n, RoleId: 'AROA' + r.id.slice(0, 17).toUpperCase(), Arn: arn('iam', 'role/' + n, 1), CreateDate: WHEN, AssumeRolePolicyDocument: r.trust, MaxSessionDuration: 3600, RoleLastUsed: {} });
  const noUser = n => `The user with name ${n} cannot be found.`;
  op('sts get-caller-identity', '', () => ({ UserId: KEY, Account: ACC, Arn: arn('sts', 'user/moto', 1) }));
  op('sts assume-role', 'role-arn role-session-name', c => {
    const n = c.p('role-arn').split('/').pop(), r = c.S.r['ro:' + n];
    if (!r) fail('AccessDenied', `User: ${arn('iam', 'user/moto', 1)} is not authorized to perform: sts:AssumeRole on resource: ${c.p('role-arn')}`);
    const d = Number(c.p('duration-seconds') || 3600), end = 10 * 3600 + d;
    if (d > 3600) fail('ValidationError', 'The requested DurationSeconds exceeds the MaxSessionDuration set for this role.');
    if (d < 900) unsure('durée trop courte');
    r.ses = { n: c.p('role-session-name'), d }; c.see('ro:' + n);
    return { Credentials: { AccessKeyId: 'ASIAEXEMPLE0000DEMO', SecretAccessKey: c.id('hash'), SessionToken: 'FQoGZXIvYXdzE' + c.id('hash'), Expiration: `2026-12-10T${String(Math.floor(end / 3600)).padStart(2, '0')}:${String(Math.floor(end % 3600 / 60)).padStart(2, '0')}:00+00:00` }, AssumedRoleUser: { AssumedRoleId: role(n, r).RoleId + ':' + r.ses.n, Arn: arn('sts', `assumed-role/${n}/${r.ses.n}`, 1) }, PackedPolicySize: 6 };
  });
  op('iam create-user', 'user-name', c => { const n = c.p('user-name'); if (c.S.r['us:' + n]) fail('EntityAlreadyExists', `User ${n} already exists`); return { User: user(n, c.put('us', n, { id: c.id('uid'), keys: [], pol: [] })) }; });
  op('iam list-users', '', c => ({ Users: c.all('us').map(([n, u]) => user(n, u)) }));
  op('iam get-user', 'user-name', c => ({ User: user(c.p('user-name'), c.get('us', 'user-name', 'NoSuchEntity', noUser)) }));
  op('iam delete-user', 'user-name', c => {
    const n = c.p('user-name'), u = c.get('us', 'user-name', 'NoSuchEntity', noUser);
    if (c.all('gr').some(([, g]) => g.users.includes(n))) fail('DeleteConflict', 'Cannot delete entity, must remove users from group first.');
    if (u.keys.length) fail('DeleteConflict', 'Cannot delete entity, must delete access keys first.');
    if (u.pol.length) fail('DeleteConflict', 'Cannot delete entity, must detach all policies first.');
    c.drop('us', n);
  });
  op('iam create-access-key', 'user-name', c => {
    const n = c.p('user-name'), u = c.get('us', 'user-name', 'NoSuchEntity', noUser);
    if (u.keys.length > 1) fail('LimitExceeded', 'Cannot exceed quota for AccessKeysPerUser: 2');
    const k = { id: ('AKIAEXEMPLE' + String(u.keys.length).padStart(4, '0') + n.toUpperCase()).slice(0, 20), s: 'Active' };
    u.keys.push(k);
    return { AccessKey: { UserName: n, AccessKeyId: k.id, Status: k.s, SecretAccessKey: c.id('hash'), CreateDate: WHEN } };
  });
  op('iam list-access-keys', 'user-name', c => ({ AccessKeyMetadata: c.get('us', 'user-name', 'NoSuchEntity', noUser).keys.map(k => ({ UserName: c.p('user-name'), AccessKeyId: k.id, Status: k.s, CreateDate: WHEN })) }));
  op('iam update-access-key', 'access-key-id status', c => { const k = c.get('us', 'user-name', 'NoSuchEntity', noUser).keys.find(x => x.id === c.p('access-key-id')); if (!k) unsure('clé inconnue'); k.s = c.p('status'); });
  op('iam delete-access-key', 'access-key-id', c => { const u = c.get('us', 'user-name', 'NoSuchEntity', noUser), i = u.keys.findIndex(k => k.id === c.p('access-key-id')); if (i < 0) fail('NoSuchEntity', `The Access Key with id ${c.p('access-key-id')} cannot be found.`); u.keys.splice(i, 1); });
  op('iam create-policy', 'policy-name policy-document', c => { const n = c.p('policy-name'), P = c.json('policy-document'); if (c.S.r['po:' + n]) fail('EntityAlreadyExists', `A policy called ${n} already exists. Duplicate names are not allowed.`); const p = c.put('po', n, { id: c.id('uid'), doc: P }); return { Policy: { PolicyName: n, PolicyId: 'ANPA' + p.id.slice(0, 17).toUpperCase(), Arn: arn('iam', 'policy/' + n, 1), Path: '/', DefaultVersionId: 'v1', AttachmentCount: 0, IsAttachable: true, CreateDate: WHEN, UpdateDate: WHEN } }; });
  op('iam create-group', 'group-name', c => { const n = c.p('group-name'); if (c.S.r['gr:' + n]) fail('EntityAlreadyExists', `Group ${n} already exists`); const g = c.put('gr', n, { id: c.id('uid'), users: [], pol: [] }); return { Group: { Path: '/', GroupName: n, GroupId: g.id, Arn: arn('iam', 'group/' + n, 1), CreateDate: WHEN } }; });
  const noGroup = n => `Group ${n} not found`, polName = c => c.p('policy-arn').split('/').pop();
  const attach = (c, r) => { const n = polName(c); if (!c.S.r['po:' + n] && !/:aws:policy/.test(c.p('policy-arn'))) fail('NoSuchEntity', `Policy ${c.p('policy-arn')} does not exist or is not attachable.`); if (!r.pol.includes(n)) r.pol.push(n); c.see('po:' + n); };
  const detach = (c, r) => { const i = r.pol.indexOf(polName(c)); if (i < 0) fail('NoSuchEntity', `Policy ${c.p('policy-arn')} was not found.`); r.pol.splice(i, 1); };
  const listed = (c, r) => ({ AttachedPolicies: r.pol.map(n => ({ PolicyName: n, PolicyArn: c.S.r['po:' + n] ? arn('iam', 'policy/' + n, 1) : 'arn:aws:iam::aws:policy/' + n })) });
  op('iam attach-group-policy', 'group-name policy-arn', c => attach(c, c.get('gr', 'group-name', 'NoSuchEntity', noGroup)));
  op('iam detach-group-policy', 'group-name policy-arn', c => detach(c, c.get('gr', 'group-name', 'NoSuchEntity', noGroup)));
  op('iam list-attached-group-policies', 'group-name', c => listed(c, c.get('gr', 'group-name', 'NoSuchEntity', noGroup)));
  op('iam attach-user-policy', 'user-name policy-arn', c => attach(c, c.get('us', 'user-name', 'NoSuchEntity', noUser)));
  op('iam list-attached-user-policies', 'user-name', c => listed(c, c.get('us', 'user-name', 'NoSuchEntity', noUser)));
  op('iam add-user-to-group', 'group-name user-name', c => { const g = c.get('gr', 'group-name', 'NoSuchEntity', noGroup); c.get('us', 'user-name', 'NoSuchEntity', noUser); if (!g.users.includes(c.p('user-name'))) g.users.push(c.p('user-name')); });
  op('iam remove-user-from-group', 'group-name user-name', c => { const g = c.get('gr', 'group-name', 'NoSuchEntity', noGroup), i = g.users.indexOf(c.p('user-name')); if (i < 0) fail('NoSuchEntity', `User ${c.p('user-name')} not in group ${c.p('group-name')}`); g.users.splice(i, 1); });
  op('iam get-group', 'group-name', c => { const n = c.p('group-name'), g = c.get('gr', 'group-name', 'NoSuchEntity', noGroup); return { Group: { Path: '/', GroupName: n, GroupId: g.id, Arn: arn('iam', 'group/' + n, 1), CreateDate: WHEN }, Users: g.users.map(u => user(u, c.S.r['us:' + u])) }; });
  op('iam list-groups-for-user', 'user-name', c => ({ Groups: c.all('gr').filter(([, g]) => g.users.includes(c.p('user-name'))).map(([n, g]) => ({ Path: '/', GroupName: n, GroupId: g.id, Arn: arn('iam', 'group/' + n, 1), CreateDate: WHEN })) }));
  op('iam create-role', 'role-name assume-role-policy-document', c => { const n = c.p('role-name'), trust = c.json('assume-role-policy-document'); if (c.S.r['ro:' + n]) fail('EntityAlreadyExists', `Role with name ${n} already exists.`); return { Role: role(n, c.put('ro', n, { id: c.id('uid'), trust, inl: {}, pol: [] })) }; });
  const noRole = n => `Role ${n} not found`;
  op('iam get-role', 'role-name', c => ({ Role: role(c.p('role-name'), c.get('ro', 'role-name', 'NoSuchEntity', noRole)) }));
  op('iam put-role-policy', 'role-name policy-name policy-document', c => { c.get('ro', 'role-name', 'NoSuchEntity', noRole).inl[c.p('policy-name')] = c.json('policy-document'); });
  op('iam list-role-policies', 'role-name', c => ({ PolicyNames: Object.keys(c.get('ro', 'role-name', 'NoSuchEntity', noRole).inl) }));
  op('iam get-role-policy', 'role-name policy-name', c => { const r = c.get('ro', 'role-name', 'NoSuchEntity', noRole), n = c.p('policy-name'); if (!r.inl[n]) fail('NoSuchEntity', `Policy ${n} not attached to role ${c.p('role-name')}`); return { RoleName: c.p('role-name'), PolicyName: n, PolicyDocument: r.inl[n] }; });
  op('iam delete-role-policy', 'role-name policy-name', c => { const r = c.get('ro', 'role-name', 'NoSuchEntity', noRole); if (!r.inl[c.p('policy-name')]) unsure('politique absente'); delete r.inl[c.p('policy-name')]; });
  op('iam delete-role', 'role-name', c => { const r = c.get('ro', 'role-name', 'NoSuchEntity', noRole); if (Object.keys(r.inl).length || r.pol.length) fail('DeleteConflict', 'Cannot delete entity, must delete policies first.'); c.drop('ro', c.p('role-name')); });
  op('iam simulate-custom-policy', 'policy-input-list action-names', c => {
    const docs = c.list('policy-input-list').map(x => c.parse(x)), R = c.has('resource-arns') ? c.list('resource-arns') : ['*'], ctx = Object.fromEntries((c.has('context-entries') ? c.list('context-entries').map(x => c.parse(x)) : []).map(e => [e.ContextKeyName, [].concat(e.ContextKeyValues)[0]]));
    c.act.verdicts = R.flatMap(r => c.list('action-names').map(a => ({ a, r, d: decide(docs, a, r, ctx) })));
    return { EvaluationResults: c.act.verdicts.map(v => ({ EvalActionName: v.a, EvalResourceName: v.r, EvalDecision: v.d })), IsTruncated: false };
  });

  // S3
  const noKeyMsg = { policy: ['NoSuchBucketPolicy', 'The bucket policy does not exist'], pab: ['NoSuchPublicAccessBlockConfiguration', 'The public access block configuration was not found'], life: ['NoSuchLifecycleConfiguration', 'The lifecycle configuration does not exist'], enc: ['ServerSideEncryptionConfigurationNotFoundError', 'The server side encryption configuration was not found'], tags: ['NoSuchTagSet', 'The TagSet does not exist'] };
  const bucket = (c, n) => { const b = c.S.r['bk:' + n]; if (!b) fail('NoSuchBucket', 'The specified bucket does not exist'); c.see('bk:' + n); return b; };
  const top = (b, k) => { const v = b.objs[k] && b.objs[k][0]; return v && !v.d ? v : null; };
  const live = b => Object.keys(b.objs).filter(k => top(b, k)).sort();
  const etag = s => `"${(() => { let h = 5381, o = ''; for (const x of s) h = Math.imul(h, 33) ^ x.charCodeAt(0); while (o.length < 32) { h = Math.imul(h ^ h >>> 11, 1597334677) ^ o.length; o += (h >>> 0).toString(16).padStart(8, '0'); } return o.slice(0, 32); })()}"`;
  function putObj(c, b, k, text) { const v = { v: b.ver ? mint(c.S, 'uuid') : 'null', c: text, n: bytes(text) }; if (b.enc) v.e = b.enc.alg; if (b.ver) (b.objs[k] = b.objs[k] || []).unshift(v); else b.objs[k] = [v]; return v; }
  function delObj(c, b, k) { if (b.ver) { const m = { v: mint(c.S, 'uuid'), d: true }; (b.objs[k] = b.objs[k] || []).unshift(m); return m; } delete b.objs[k]; return null; }
  function make(c, n) { if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(n)) fail('InvalidBucketName', 'The specified bucket is not valid.'); if (c.S.r['bk:' + n]) fail('BucketAlreadyOwnedByYou', 'Your previous request to create the named bucket succeeded and you already own it.'); c.put('bk', n, { objs: {} }); }
  op('s3api list-buckets', '', c => ({ Buckets: c.all('bk').map(([Name]) => ({ Name, CreationDate: WHEN })), Owner: { DisplayName: 'webfile', ID: 'bcaf1ffd86f41161ca5fb16fd081034f' } }));
  op('s3api put-bucket-versioning', 'bucket versioning-configuration', c => { bucket(c, c.p('bucket')).ver = c.json('versioning-configuration').Status; });
  op('s3api get-bucket-versioning', 'bucket', c => ({ Status: bucket(c, c.p('bucket')).ver || null }));
  op('s3api list-object-versions', 'bucket', c => {
    const b = bucket(c, c.p('bucket')), who = { DisplayName: 'webfile', ID: '75aa57f09aa0c8caeab4f8c24e99d10f8e7faeebf76c078efc7c6caea54ba06a' }, pre = c.p('prefix') || '';
    const all = Object.keys(b.objs).sort().filter(k => k.startsWith(pre)).flatMap(k => b.objs[k].map((v, i) => ({ k, v, i }))), V = all.filter(x => !x.v.d), D = all.filter(x => x.v.d);
    return { Versions: V.length ? V.map(({ k, v, i }) => ({ ETag: etag(v.c), Size: v.n, StorageClass: 'STANDARD', Key: k, VersionId: v.v, IsLatest: !i, LastModified: WHEN, Owner: who })) : null, DeleteMarkers: D.length ? D.map(({ k, v, i }) => ({ Owner: who, Key: k, VersionId: v.v, IsLatest: !i, LastModified: WHEN })) : null };
  });
  op('s3api list-objects-v2', 'bucket', c => { const b = bucket(c, c.p('bucket')), K = live(b).filter(k => k.startsWith(c.p('prefix') || '')); return { Contents: K.length ? K.map(Key => ({ Key, LastModified: WHEN, ETag: etag(top(b, Key).c), Size: top(b, Key).n, StorageClass: 'STANDARD' })) : null, RequestCharged: null }; });
  op('s3api head-object', 'bucket key', c => { const b = c.S.r['bk:' + c.p('bucket')], v = b && top(b, c.p('key')); if (!v) fail('404', 'Not Found'); c.see('bk:' + c.p('bucket')); return { AcceptRanges: 'bytes', LastModified: WHEN, ContentLength: v.n, ETag: etag(v.c), VersionId: b.ver ? v.v : null, ContentType: 'text/plain', ServerSideEncryption: v.e || null, Metadata: {} }; });
  op('s3api delete-object', 'bucket key', c => {
    const b = bucket(c, c.p('bucket')), k = c.p('key'), v = c.p('version-id');
    if (v) { const i = (b.objs[k] || []).findIndex(x => x.v === v); if (i < 0) fail('NoSuchVersion', 'The specified version does not exist.'); const [x] = b.objs[k].splice(i, 1); if (!b.objs[k].length) delete b.objs[k]; c.act.gone = x; return { DeleteMarker: x.d ? true : null, VersionId: v }; }
    const m = delObj(c, b, k); return m ? { DeleteMarker: true, VersionId: m.v } : {};
  });
  const setting = (what, need, set, get, field) => {
    op(`s3api put-${what}`, 'bucket ' + need, c => { const b = bucket(c, c.p('bucket')); b[field] = set(c.parse(c.list(need).join(' ')), b); });
    op(`s3api get-${what}`, 'bucket', c => { const b = bucket(c, c.p('bucket')); if (!b[field]) fail(...noKeyMsg[field]); return get(b[field]); });
    op(`s3api delete-${what.replace('-configuration', '')}`, 'bucket', c => { delete bucket(c, c.p('bucket'))[field]; });
  };
  setting('public-access-block', 'public-access-block-configuration', o => Object.fromEntries(['BlockPublicAcls', 'IgnorePublicAcls', 'BlockPublicPolicy', 'RestrictPublicBuckets'].map(k => [k, String(o[k]) === 'true'])), v => ({ PublicAccessBlockConfiguration: v }), 'pab');
  setting('bucket-policy', 'policy', (o, b) => { const open = [].concat(o.Statement).some(s => s.Effect === 'Allow' && s.Principal === '*' && !s.Condition); if (open && b.pab && b.pab.BlockPublicPolicy) fail('AccessDenied', 'Access Denied'); return o; }, v => ({ Policy: JSON.stringify(v) }), 'policy');
  setting('bucket-lifecycle-configuration', 'lifecycle-configuration', o => o.Rules, v => ({ Rules: v.map(r => ({ Expiration: r.Expiration, ID: r.ID, Filter: r.Filter, Status: r.Status })) }), 'life');
  setting('bucket-encryption', 'server-side-encryption-configuration', o => ({ alg: o.Rules[0].ApplyServerSideEncryptionByDefault.SSEAlgorithm }), v => ({ ServerSideEncryptionConfiguration: { Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: v.alg }, BucketKeyEnabled: false }] } }), 'enc');
  setting('bucket-tagging', 'tagging', o => toTags(o.TagSet), v => ({ TagSet: v.map(([Key, Value]) => ({ Key, Value })) }), 'tags');

  // EC2 : réseau
  const DEF = ['172.31.0.0/20', '172.31.16.0/20', '172.31.32.0/20'], ZONES = ['a', 'b', 'c'];
  const tagged = r => (r.tags || []).map(([Key, Value]) => ({ Key, Value }));
  const vpc = (id, v) => ({ CidrBlock: v.cidr, DhcpOptionsId: 'default', State: 'available', VpcId: id, OwnerId: ACC, InstanceTenancy: 'default', IsDefault: !!v.def, Tags: tagged(v) });
  const free = (c, id, s) => cidr(s.cidr).size - 5 - c.all('in').filter(([, i]) => i.sub === id && i.s !== 'terminated').length;
  const subnet = (c, id, s) => ({ AvailabilityZone: REGION + s.az, AvailableIpAddressCount: free(c, id, s), CidrBlock: s.cidr, DefaultForAz: !!s.def, MapPublicIpOnLaunch: !!s.def, State: 'available', SubnetId: id, VpcId: s.vpc, OwnerId: ACC, Tags: tagged(s) });
  const rules = l => { const by = []; l.forEach(r => { let g = by.find(x => x.FromPort === r.port && x.IpProtocol === r.proto); if (!g) { g = { FromPort: r.port, IpProtocol: r.proto, IpRanges: [], Ipv6Ranges: [], PrefixListIds: [], ToPort: r.port, UserIdGroupPairs: [] }; by.push(g); } g.IpRanges.push({ CidrIp: r.cidr }); }); return by; };
  const sgroup = (id, g) => ({ Description: g.desc, GroupName: g.n, IpPermissions: rules(g.in), OwnerId: ACC, GroupId: id, IpPermissionsEgress: [{ IpProtocol: '-1', IpRanges: [{ CidrIp: '0.0.0.0/0' }], Ipv6Ranges: [], PrefixListIds: [], UserIdGroupPairs: [] }], Tags: tagged(g), VpcId: g.vpc });
  // Un « describe » : par identifiants, par filtres, sinon tout
  function pick(c, kind, flag, FIELD, code, msg) {
    let L = c.all(kind);
    if (c.has(flag)) { const ids = c.list(flag); ids.forEach(id => { if (!c.S.r[`${kind}:${id}`]) fail(code, msg(id)); }); L = L.filter(([id]) => ids.includes(id)); }
    if (c.has('filters')) c.list('filters').map(x => c.parse(x)).forEach(f => { const g = FIELD[f.Name] || (/^tag:/.test(f.Name) ? (id, r) => ((r.tags || []).find(t => t[0] === f.Name.slice(4)) || [])[1] : null); if (!g) unsure('filtre ' + f.Name); c.act.filter = f; L = L.filter(([id, r]) => f.Values.some(v => glob(v, String(g(id, r))))); });
    L.forEach(([id]) => c.see(`${kind}:${id}`));
    return L;
  }
  op('ec2 create-vpc', 'cidr-block', c => { const n = c.p('cidr-block'); if (cidr(n).len < 16 || cidr(n).len > 28) fail('InvalidVpc.Range', `The CIDR '${n}' is invalid.`); const id = c.id('vpc'); return { Vpc: vpc(id, c.put('vp', id, { cidr: n })) }; });
  op('ec2 describe-vpcs', '', c => ({ Vpcs: pick(c, 'vp', 'vpc-ids', { 'vpc-id': id => id, 'is-default': (id, r) => !!r.def, cidr: (id, r) => r.cidr }, 'InvalidVpcID.NotFound', id => `The vpc ID '${id}' does not exist`).map(([id, v]) => vpc(id, v)) }));
  op('ec2 delete-vpc', 'vpc-id', c => { const id = c.p('vpc-id'); c.get('vp', 'vpc-id', 'InvalidVpcID.NotFound', x => `The vpc ID '${x}' does not exist`); if (['sn', 'sg', 'rt'].some(k => c.all(k).some(([, r]) => r.vpc === id)) || c.all('ig').some(([, g]) => g.vpc === id)) fail('DependencyViolation', `The vpc '${id}' has dependencies and cannot be deleted.`); c.drop('vp', id); });
  op('ec2 create-tags', 'resources tags', c => { const T = c.list('tags').map(x => c.parse(x)); c.list('resources').forEach(id => { const k = Object.keys(c.S.r).find(x => x.slice(3) === id); if (!k) fail('InvalidID', `The ID '${id}' is not valid`); const r = c.S.r[k]; r.tags = (r.tags || []).filter(t => !T.some(n => n.Key === t[0])).concat(toTags(T)); c.see(k); }); });
  op('ec2 delete-tags', 'resources tags', c => { const T = c.list('tags').map(x => c.parse(x)); c.list('resources').forEach(id => { const k = Object.keys(c.S.r).find(x => x.slice(3) === id), r = c.S.r[k]; r.tags = (r.tags || []).filter(t => !T.some(n => n.Key === t[0])); if (!r.tags.length) delete r.tags; c.see(k); }); });
  op('ec2 create-subnet', 'vpc-id cidr-block', c => {
    const n = c.p('cidr-block'), v = c.get('vp', 'vpc-id', 'InvalidVpcID.NotFound', x => `The vpc ID '${x}' does not exist`);
    if (!within(n, v.cidr)) fail('InvalidSubnet.Range', `The CIDR '${n}' is invalid.`);
    if (c.all('sn').some(([, s]) => s.vpc === c.p('vpc-id') && overlap(s.cidr, n))) fail('InvalidSubnet.Conflict', `The CIDR '${n}' conflicts with another subnet`);
    const id = c.id('subnet'); return { Subnet: subnet(c, id, c.put('sn', id, { vpc: c.p('vpc-id'), cidr: n, az: (c.p('availability-zone') || REGION + 'a').slice(-1) })) };
  });
  op('ec2 describe-subnets', '', c => ({ Subnets: pick(c, 'sn', 'subnet-ids', { 'vpc-id': (id, s) => s.vpc, 'availability-zone': (id, s) => REGION + s.az, 'default-for-az': (id, s) => !!s.def }, 'InvalidSubnetID.NotFound', id => `The subnet ID '${id}' does not exist`).map(([id, s]) => subnet(c, id, s)) }));
  op('ec2 delete-subnet', 'subnet-id', c => { const id = c.p('subnet-id'); c.get('sn', 'subnet-id', 'InvalidSubnetID.NotFound', x => `The subnet ID '${x}' does not exist`); if (c.all('in').some(([, i]) => i.sub === id && i.s !== 'terminated')) fail('DependencyViolation', `The subnet '${id}' has dependencies and cannot be deleted.`); c.all('rt').forEach(([, r]) => { r.subs = r.subs.filter(x => x !== id); }); c.drop('sn', id); });
  const gateway = (id, g) => ({ Attachments: g.vpc ? [{ State: 'available', VpcId: g.vpc }] : [], InternetGatewayId: id, OwnerId: ACC, Tags: tagged(g) });
  op('ec2 create-internet-gateway', '', c => { const id = c.id('igw'); return { InternetGateway: gateway(id, c.put('ig', id, {})) }; });
  op('ec2 attach-internet-gateway', 'internet-gateway-id vpc-id', c => { const g = c.get('ig', 'internet-gateway-id', 'InvalidInternetGatewayID.NotFound', x => `InternetGatewayID ${x} does not exist.`); if (g.vpc) fail('Resource.AlreadyAssociated', `resource ${c.p('internet-gateway-id')} is already attached to network ${g.vpc}`); g.vpc = c.p('vpc-id'); });
  op('ec2 detach-internet-gateway', 'internet-gateway-id vpc-id', c => { delete c.get('ig', 'internet-gateway-id', 'InvalidInternetGatewayID.NotFound', x => `InternetGatewayID ${x} does not exist.`).vpc; });
  op('ec2 describe-internet-gateways', '', c => ({ InternetGateways: pick(c, 'ig', 'internet-gateway-ids', { 'attachment.vpc-id': (id, g) => g.vpc }, 'InvalidInternetGatewayID.NotFound', id => `InternetGatewayID ${id} does not exist.`).map(([id, g]) => gateway(id, g)) }));
  const rtable = (id, t) => ({ Associations: t.subs.map(SubnetId => ({ Main: false, RouteTableId: id, SubnetId })), RouteTableId: id, Routes: t.routes.map(([DestinationCidrBlock, GatewayId], i) => ({ DestinationCidrBlock, GatewayId, Origin: i ? 'CreateRoute' : 'CreateRouteTable', State: 'active' })), Tags: tagged(t), VpcId: t.vpc, OwnerId: ACC });
  op('ec2 create-route-table', 'vpc-id', c => { const v = c.get('vp', 'vpc-id', 'InvalidVpcID.NotFound', x => `The vpc ID '${x}' does not exist`), id = c.id('rtb'); return { RouteTable: rtable(id, c.put('rt', id, { vpc: c.p('vpc-id'), routes: [[v.cidr, 'local']], subs: [] })) }; });
  const table = c => c.get('rt', 'route-table-id', 'InvalidRouteTableID.NotFound', x => `The routeTable ID '${x}' does not exist`);
  op('ec2 create-route', 'route-table-id', c => { const t = table(c), d = c.p('destination-cidr-block'), g = c.S.r['ig:' + c.p('gateway-id')]; if (!g) fail('InvalidGatewayID.NotFound', `The gateway ID '${c.p('gateway-id')}' does not exist`); if (g.vpc !== t.vpc) fail('InvalidParameterValue', `route table ${c.p('route-table-id')} and network gateway ${c.p('gateway-id')} belong to different networks`); if (t.routes.some(r => r[0] === d)) fail('RouteAlreadyExists', `The route identified by ${d} already exists`); t.routes.push([d, c.p('gateway-id')]); c.see('ig:' + c.p('gateway-id')); return { Return: true }; });
  op('ec2 delete-route', 'route-table-id', c => { const t = table(c), i = t.routes.findIndex(r => r[0] === c.p('destination-cidr-block')); if (i < 0) fail('InvalidRoute.NotFound', `no route with destination-cidr-block ${c.p('destination-cidr-block')} in route table ${c.p('route-table-id')}`); if (t.routes[i][1] === 'local') fail('InvalidParameterValue', `cannot remove local route ${t.routes[i][0]} in route table ${c.p('route-table-id')}`); t.routes.splice(i, 1); });
  op('ec2 associate-route-table', 'route-table-id subnet-id', c => { const t = table(c); c.all('rt').forEach(([, r]) => { r.subs = r.subs.filter(x => x !== c.p('subnet-id')); }); t.subs.push(c.p('subnet-id')); c.see('sn:' + c.p('subnet-id')); return { AssociationId: c.id('assoc') }; });
  op('ec2 describe-route-tables', '', c => { if (!c.has('route-table-ids') && !c.has('filters')) unsure('tables par défaut'); return { RouteTables: pick(c, 'rt', 'route-table-ids', { 'association.subnet-id': (id, t) => t.subs.join() }, 'InvalidRouteTableID.NotFound', id => `The routeTable ID '${id}' does not exist`).map(([id, t]) => rtable(id, t)) }; });
  const noSg = x => `The security group '${x}' does not exist`, group = c => c.get('sg', 'group-id', 'InvalidGroup.NotFound', noSg);
  op('ec2 create-security-group', 'group-name description', c => { if (c.all('sg').some(([, g]) => g.vpc === c.p('vpc-id') && g.n === c.p('group-name'))) fail('InvalidGroup.Duplicate', `The security group '${c.p('group-name')}' already exists`); const id = c.id('sg'); c.put('sg', id, { n: c.p('group-name'), desc: c.p('description'), vpc: c.p('vpc-id'), in: [] }); return { GroupId: id }; });
  op('ec2 describe-security-groups', '', c => { if (!c.has('group-ids') && !c.has('filters')) unsure('groupes par défaut'); return { SecurityGroups: pick(c, 'sg', 'group-ids', { 'group-name': (id, g) => g.n, 'ip-permission.cidr': (id, g) => g.in.map(r => r.cidr).join() }, 'InvalidGroup.NotFound', noSg).map(([id, g]) => sgroup(id, g)) }; });
  const rule = c => ({ proto: c.p('protocol'), port: Number(c.p('port')), cidr: c.p('cidr') }), sameRule = a => b => a.proto === b.proto && a.port === b.port && a.cidr === b.cidr;
  op('ec2 authorize-security-group-ingress', 'group-id', c => { const g = group(c), r = rule(c); if (!r.cidr || !r.port) unsure('règle incomplète'); if (g.in.some(sameRule(r))) fail('InvalidPermission.Duplicate', `the specified rule "peer: ${r.cidr}, TCP, from port: ${r.port}, to port: ${r.port}, ALLOW" already exists`); g.in.push(r); return { Return: true, SecurityGroupRules: [{ SecurityGroupRuleId: c.id('sgr'), GroupId: c.p('group-id'), IsEgress: false, IpProtocol: r.proto, FromPort: r.port, ToPort: r.port, CidrIpv4: r.cidr, Tags: [] }] }; });
  op('ec2 revoke-security-group-ingress', 'group-id', c => { const g = group(c), i = g.in.findIndex(sameRule(rule(c))); if (i < 0) fail('InvalidPermission.NotFound', 'The specified rule does not exist in this security group.'); g.in.splice(i, 1); return { Return: true }; });
  op('ec2 delete-security-group', 'group-id', c => { group(c); if (c.all('in').some(([, i]) => i.sg === c.p('group-id') && i.s !== 'terminated')) fail('DependencyViolation', `resource ${c.p('group-id')} has a dependent object`); c.drop('sg', c.p('group-id')); });

  // EC2 : machines et disques
  const CODE = { pending: 0, running: 16, 'shutting-down': 32, terminated: 48, stopping: 64, stopped: 80 }, st = Name => ({ Code: CODE[Name], Name });
  const inst = (c, id, i) => { const s = c.S.r['sn:' + i.sub]; return { ImageId: i.ami, InstanceId: id, InstanceType: i.type, Placement: { AvailabilityZone: REGION + (s ? s.az : i.az || 'a'), GroupName: '', Tenancy: 'default' }, PrivateIpAddress: i.s === 'terminated' ? null : i.ip, PublicIpAddress: i.pub && i.s === 'running' ? i.pub : null, State: st(i.s), SubnetId: i.sub, VpcId: s ? s.vpc : null, SecurityGroups: i.sg ? [{ GroupName: (c.S.r['sg:' + i.sg] || {}).n, GroupId: i.sg }] : [], Tags: i.tags ? tagsOf(i) : null }; };
  function boot(c, o) { const s = c.S.r['sn:' + o.sub], used = c.all('in').filter(([, i]) => i.sub === o.sub).length, id = mint(c.S, 'i'); c.S.r['in:' + id] = { s: 'running', ip: nip(cidr(s ? s.cidr : '172.31.0.0/20').lo + 4 + used), ...o }; return id; }
  op('ec2 describe-images', '', c => { c.act.many = 'ami'; return { Images: [{ ImageId: c.S.ami || 'ami-03cf127a' }] }; });
  op('ec2 run-instances', 'image-id', c => {
    const n = Number(c.p('count') || 1), sub = c.p('subnet-id'), out = [];
    if (!/^ami-/.test(c.p('image-id'))) fail('InvalidAMIID.Malformed', `Invalid id: "${c.p('image-id')}" (expecting "ami-...")`);
    if (c.S.vars.AMI && c.p('image-id') !== c.S.vars.AMI) fail('InvalidAMIID.NotFound', `The image id '[${c.p('image-id')}]' does not exist`);
    if (!c.S.r['sn:' + sub]) fail('InvalidSubnetID.NotFound', `The subnet ID '${sub}' does not exist`);
    const tags = c.has('tag-specifications') ? toTags(c.parse(c.p('tag-specifications')).Tags) : null;
    for (let i = 0; i < n; i++) out.push(boot(c, { ami: c.p('image-id'), type: c.p('instance-type') || 'm1.small', sub, sg: c.p('security-group-ids'), ...(tags ? { tags } : {}) }));
    out.forEach(id => c.see('in:' + id));
    return { Instances: out.map(id => ({ ...inst(c, id, c.S.r['in:' + id]), State: st('pending') })), OwnerId: ACC };
  });
  const noInst = x => `The instance ID '${x}' does not exist`, FI = { 'instance-state-name': (id, i) => i.s, 'instance-type': (id, i) => i.type, 'subnet-id': (id, i) => i.sub };
  op('ec2 describe-instances', '', c => ({ Reservations: pick(c, 'in', 'instance-ids', FI, 'InvalidInstanceID.NotFound', noInst).map(([id, i]) => ({ Groups: [], Instances: [inst(c, id, i)], OwnerId: ACC })) }));
  op('ec2 describe-instance-status', '', c => ({ InstanceStatuses: pick(c, 'in', 'instance-ids', FI, 'InvalidInstanceID.NotFound', noInst).filter(([, i]) => c.has('include-all-instances') || i.s === 'running').map(([id, i]) => ({ InstanceId: id, InstanceState: st(i.s), InstanceStatus: { Status: i.s === 'running' ? 'ok' : 'not-applicable' }, SystemStatus: { Status: i.s === 'running' ? 'ok' : 'not-applicable' } })) }));
  const move = (name, list, from, now, end) => op(`ec2 ${name}`, 'instance-ids', c => ({ [list]: c.list('instance-ids').map(id => {
    const i = c.S.r['in:' + id], was = i && i.s;
    if (!i) fail('InvalidInstanceID.NotFound', noInst(id));
    c.see('in:' + id);
    if (was === end) return { CurrentState: st(end), InstanceId: id, PreviousState: st(end) };
    if (!from.includes(was)) fail('IncorrectInstanceState', name === 'start-instances' ? `The instance '${id}' is not in a state from which it can be started.` : `This instance '${id}' is not in a state from which it can be stopped.`);
    if (end === 'terminated' && i.lock) fail('OperationNotPermitted', `The instance '${id}' may not be terminated. Modify its 'disableApiTermination' instance attribute and try again.`);
    i.s = end; if (end !== 'running') delete i.pub;
    if (end === 'terminated') refill(c, id);
    return { CurrentState: st(now), InstanceId: id, PreviousState: st(was) };
  }) }));
  move('stop-instances', 'StoppingInstances', ['running'], 'stopping', 'stopped');
  move('start-instances', 'StartingInstances', ['stopped'], 'pending', 'running');
  move('terminate-instances', 'TerminatingInstances', ['running', 'stopped'], 'shutting-down', 'terminated');
  op('ec2 modify-instance-attribute', 'instance-id', c => { const i = c.get('in', 'instance-id', 'InvalidInstanceID.NotFound', noInst); if (c.has('disable-api-termination')) i.lock = true; else if (c.has('no-disable-api-termination')) delete i.lock; else unsure('attribut'); });
  const vol = (id, v) => ({ Attachments: [], AvailabilityZone: REGION + v.az, CreateTime: WHEN, Encrypted: false, Size: v.size, SnapshotId: v.snap || '', State: 'available', VolumeId: id, Iops: v.type === 'gp3' ? 3000 : 100, Tags: v.tags ? tagsOf(v) : null, VolumeType: v.type });
  const noVol = x => `The volume '${x}' does not exist.`, noSnap = x => `The snapshot '${x}' does not exist.`;
  op('ec2 create-volume', 'availability-zone', c => { const s = c.p('snapshot-id'), from = s && c.S.r['sp:' + s]; if (s && !from) fail('InvalidSnapshot.NotFound', noSnap(s)); if (!s && !c.p('size')) fail('MissingParameter', 'The request must contain the parameter size or snapshotId'); const id = c.id('vol'); if (s) c.see('sp:' + s); return { ...vol(id, c.put('vo', id, { az: c.p('availability-zone').slice(-1), size: Number(c.p('size') || from.size), type: c.p('volume-type') || 'gp2', ...(s ? { snap: s } : {}) })), State: 'creating' }; });
  op('ec2 describe-volumes', '', c => ({ Volumes: pick(c, 'vo', 'volume-ids', { status: () => 'available', 'volume-type': (id, v) => v.type, 'snapshot-id': (id, v) => v.snap }, 'InvalidVolume.NotFound', noVol).map(([id, v]) => vol(id, v)) }));
  op('ec2 delete-volume', 'volume-id', c => { c.get('vo', 'volume-id', 'InvalidVolume.NotFound', noVol); c.drop('vo', c.p('volume-id')); });
  op('ec2 modify-volume', 'volume-id', c => { const v = c.get('vo', 'volume-id', 'InvalidVolume.NotFound', noVol), n = Number(c.p('size')), was = v.size; if (n < was) fail('InvalidParameterValue', `New size cannot be smaller than existing size`); v.size = n; return { VolumeModification: { VolumeId: c.p('volume-id'), ModificationState: 'modifying', TargetSize: n, OriginalSize: was } }; });
  const snap = (id, s) => ({ Description: s.desc, Encrypted: false, OwnerId: ACC, Progress: '100%', SnapshotId: id, StartTime: WHEN, State: 'completed', VolumeId: s.vol, VolumeSize: s.size });
  op('ec2 create-snapshot', 'volume-id', c => { const v = c.get('vo', 'volume-id', 'InvalidVolume.NotFound', noVol), id = c.id('snap'); return { ...snap(id, c.put('sp', id, { vol: c.p('volume-id'), size: v.size, desc: c.p('description') || '' })), State: 'pending' }; });
  op('ec2 describe-snapshots', '', c => { if (!c.has('snapshot-ids') && c.p('owner-ids') !== 'self') unsure('instantanés publics'); return { Snapshots: pick(c, 'sp', 'snapshot-ids', { 'volume-id': (id, s) => s.vol }, 'InvalidSnapshot.NotFound', noSnap).map(([id, s]) => snap(id, s)) }; });
  op('ec2 delete-snapshot', 'snapshot-id', c => { c.get('sp', 'snapshot-id', 'InvalidSnapshot.NotFound', noSnap); c.drop('sp', c.p('snapshot-id')); });
  op('ec2 create-launch-template', 'launch-template-name launch-template-data', c => { const n = c.p('launch-template-name'), d = c.json('launch-template-data'); if (c.S.r['lt:' + n]) fail('InvalidLaunchTemplateName.AlreadyExistsException', 'Launch template name already in use.'); const t = c.put('lt', n, { id: c.id('lt'), ami: d.ImageId, type: d.InstanceType, v: 1 }); return { LaunchTemplate: { LaunchTemplateId: t.id, LaunchTemplateName: n, CreateTime: WHEN, DefaultVersionNumber: 1, LatestVersionNumber: 1 } }; });

  // DynamoDB
  const noTable = () => 'Requested resource not found', dtable = c => c.get('tb', 'table-name', 'ResourceNotFoundException', noTable), plain = v => (v === undefined ? undefined : 'N' in v ? Number(v.N) : 'S' in v ? v.S : unsure('type DynamoDB'));
  const keyOf = (t, i) => t.keys.map(k => JSON.stringify(i[k[0]])).join('|');
  const keyed = (c, t, i, exact) => { if (exact && Object.keys(i).length !== t.keys.length || t.keys.some(k => !i[k[0]] || !(k[2] in i[k[0]]))) fail('ValidationException', exact ? 'The provided key element does not match the schema' : `One or more parameter values were invalid: Missing the key ${(t.keys.find(k => !i[k[0]]) || [''])[0]} in the item`); };
  const val = (c, w, names) => { const V = c.has('expression-attribute-values') ? c.json('expression-attribute-values') : {}; return w[0] === ':' ? (V[w] ? plain(V[w]) : unsure('valeur ' + w)) : w[0] === '#' ? unsure(names) : w; };
  // Une condition : a = :v AND b > :w, attribute_exists(a), begins_with(a, :v)
  const meets = (c, e, item) => e.split(/\s+AND\s+/i).every(p => {
    let m = p.trim().match(/^(attribute_not_exists|attribute_exists)\((\w+)\)$/);
    if (m) return !!(item && item[m[2]]) === (m[1] === 'attribute_exists');
    m = p.trim().match(/^begins_with\((\w+),\s*(:\w+)\)$/);
    if (m) return !!item && String(plain(item[m[1]])).startsWith(val(c, m[2]));
    m = p.trim().match(/^(\w+)\s*(=|<>|<=|>=|<|>)\s*(:\w+)$/) || unsure('condition ' + p);
    const a = item && plain(item[m[1]]), b = val(c, m[3]);
    return a !== undefined && a !== null && { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[m[2]];
  });
  const guard = (c, item) => { if (c.has('condition-expression') && !meets(c, c.p('condition-expression'), item)) fail('ConditionalCheckFailedException', 'The conditional request failed'); };
  op('dynamodb create-table', 'table-name attribute-definitions key-schema', c => {
    const n = c.p('table-name'), A = Object.fromEntries(c.list('attribute-definitions').map(x => c.parse(x)).map(a => [a.AttributeName, a.AttributeType]));
    if (c.S.r['tb:' + n]) fail('ResourceInUseException', `Table already exists: ${n}`);
    c.put('tb', n, { keys: c.list('key-schema').map(x => c.parse(x)).map(k => [k.AttributeName, k.KeyType, A[k.AttributeName]]), items: [] });
    return { TableDescription: { TableName: n, TableStatus: 'ACTIVE', TableArn: arn('dynamodb', 'table/' + n), ItemCount: 0 } };
  });
  op('dynamodb describe-table', 'table-name', c => ({ Table: { TableName: c.p('table-name'), TableStatus: 'ACTIVE', ItemCount: dtable(c).items.length, KeySchema: dtable(c).keys.map(k => ({ AttributeName: k[0], KeyType: k[1] })) } }));
  op('dynamodb list-tables', '', c => ({ TableNames: c.all('tb').map(([n]) => n) }));
  op('dynamodb put-item', 'table-name item', c => { const t = dtable(c), it = c.json('item'); keyed(c, t, it); const i = t.items.findIndex(x => keyOf(t, x) === keyOf(t, it)); guard(c, t.items[i]); c.act.over = i >= 0; if (i < 0) t.items.push(it); else t.items[i] = it; });
  op('dynamodb get-item', 'table-name key', c => { const t = dtable(c), k = c.json('key'); keyed(c, t, k, true); const it = t.items.find(x => keyOf(t, x) === keyOf(t, k)); c.act.hit = it ? [t.items.indexOf(it)] : []; return { Item: it || null }; });
  op('dynamodb delete-item', 'table-name key', c => { const t = dtable(c), k = c.json('key'); keyed(c, t, k, true); const i = t.items.findIndex(x => keyOf(t, x) === keyOf(t, k)); guard(c, t.items[i]); if (i >= 0) t.items.splice(i, 1); });
  op('dynamodb update-item', 'table-name key', c => {
    const t = dtable(c), k = c.json('key'); keyed(c, t, k, true);
    let it = t.items.find(x => keyOf(t, x) === keyOf(t, k)); guard(c, it);
    const V = c.has('expression-attribute-values') ? c.json('expression-attribute-values') : {}, e = c.p('update-expression') || unsure('sans --update-expression'), done = {};
    if (!it) { it = { ...k }; t.items.push(it); }
    if (!/^SET /i.test(e)) { const m = e.match(/^REMOVE (\w+)$/i) || unsure('expression ' + e); delete it[m[1]]; } else e.slice(4).split(/\s*,\s*/).forEach(p => { const m = p.match(/^(\w+)\s*=\s*(?:(\w+)\s*([+-])\s*)?(:\w+)$/) || unsure('expression ' + p); it[m[1]] = m[2] ? { N: String(plain(it[m[2]]) + (m[3] === '+' ? 1 : -1) * plain(V[m[4]])) } : V[m[4]]; done[m[1]] = it[m[1]]; });
    c.act.hit = [t.items.indexOf(it)];
    return { Attributes: { ALL_NEW: it, UPDATED_NEW: done }[c.p('return-values')] || null };
  });
  const found = (c, t, L, scanned) => { c.act.hit = L.map(x => t.items.indexOf(x)); c.act.scanned = scanned; const by = [...L].sort((a, b) => (t.keys[1] ? plain(a[t.keys[1][0]]) - plain(b[t.keys[1][0]]) : 0)); return { Items: scanned === t.items.length && !c.has('key-condition-expression') ? L : by, Count: L.length, ScannedCount: scanned, ConsumedCapacity: null }; };
  op('dynamodb scan', 'table-name', c => { const t = dtable(c); return found(c, t, t.items.filter(i => !c.has('filter-expression') || meets(c, c.p('filter-expression'), i)), t.items.length); });
  op('dynamodb query', 'table-name', c => {
    const t = dtable(c), e = c.p('key-condition-expression') || unsure('sans condition');
    if (!new RegExp(`(^|AND )${t.keys[0][0]} = `).test(e)) fail('ValidationException', `Query condition missed key schema element: ${t.keys[0][0]}`);
    const L = t.items.filter(i => meets(c, e, i));
    return found(c, t, L.filter(i => !c.has('filter-expression') || meets(c, c.p('filter-expression'), i)), L.length);
  });
  op('dynamodb delete-table', 'table-name', c => { const n = c.p('table-name'), k = dtable(c).items.length; c.drop('tb', n); return { TableDescription: { TableName: n, TableStatus: 'DELETING', ItemCount: k } }; });

  // SQS et SNS
  const url = n => `${HOST}/${ACC}/${n}`, noQueue = ['AWS.SimpleQueueService.NonExistentQueue', 'The specified queue does not exist.'];
  const queue = c => { const n = (c.p('queue-url') || '').split('/').pop(), q = c.S.r['qu:' + n]; if (!q) fail(...noQueue); c.see('qu:' + n); c.act.q = n; return q; };
  const seen = (c, m) => (m.until || 0) > c.S.t;
  op('sqs create-queue', 'queue-name', c => {
    const n = c.p('queue-name'), A = c.has('attributes') ? c.json('attributes') : {}, d = A.RedrivePolicy ? JSON.parse(A.RedrivePolicy) : null;
    if (/\.fifo$/.test(n) !== (A.FifoQueue === 'true')) unsure('file FIFO');
    if (!c.S.r['qu:' + n]) c.put('qu', n, { vis: Number(A.VisibilityTimeout || 30), msg: [], ...(d ? { dlq: d.deadLetterTargetArn.split(':').pop(), max: Number(d.maxReceiveCount) } : {}), ...(c.has('tags') ? { tags: Object.entries(c.parse(c.p('tags'))) } : {}) });
    return { QueueUrl: url(n) };
  });
  op('sqs list-queues', '', c => { const L = c.all('qu').map(([n]) => url(n)); return { QueueUrls: L.length ? L : null }; });
  op('sqs get-queue-url', 'queue-name', c => { if (!c.S.r['qu:' + c.p('queue-name')]) fail(...noQueue); c.see('qu:' + c.p('queue-name')); return { QueueUrl: url(c.p('queue-name')) }; });
  op('sqs get-queue-attributes', 'queue-url', c => {
    const q = queue(c), n = c.act.q, want = c.has('attribute-names') ? c.list('attribute-names') : [], all = { ApproximateNumberOfMessages: String(q.msg.filter(m => !seen(c, m)).length), ApproximateNumberOfMessagesNotVisible: String(q.msg.filter(m => seen(c, m)).length), QueueArn: arn('sqs', n), VisibilityTimeout: String(q.vis), RedrivePolicy: q.dlq ? JSON.stringify({ deadLetterTargetArn: arn('sqs', q.dlq), maxReceiveCount: q.max }) : null };
    if (want.some(w => !(w in all))) unsure('attribut de file');
    return { Attributes: want.length ? Object.fromEntries(Object.entries(all).filter(([k]) => want.includes(k))) : null };
  });
  const drop = (c, q, body, from) => { const m = { id: mint(c.S, 'uuid'), b: body, n: 0, ...(from ? { from } : {}) }; q.msg.push(m); return m; };
  op('sqs send-message', 'queue-url message-body', c => { const q = queue(c), m = drop(c, q, c.p('message-body')); if (c.has('delay-seconds')) { m.until = c.S.t + Number(c.p('delay-seconds')); m.late = true; } return { MD5OfMessageBody: etag(m.b).slice(1, -1), MessageId: m.id }; });
  op('sqs receive-message', 'queue-url', c => {
    const q = queue(c), max = Number(c.p('max-number-of-messages') || 1), D = q.dlq && c.S.r['qu:' + q.dlq], got = [], vis = c.has('visibility-timeout') ? Number(c.p('visibility-timeout')) : q.vis;
    c.act.hidden = q.msg.filter(m => seen(c, m)).length;
    for (const m of [...q.msg]) {
      if (got.length >= max) break;
      if (seen(c, m)) continue;
      if (D && m.n >= q.max) { q.msg.splice(q.msg.indexOf(m), 1); D.msg.push({ id: m.id, b: m.b, n: m.n }); c.act.dead = q.dlq; c.see('qu:' + q.dlq); continue; }
      m.n++; delete m.late; m.until = c.S.t + vis; m.rh = mint(c.S, 'hash'); got.push(m);
    }
    c.act.got = got.map(m => m.id);
    return { Messages: got.length ? got.map(m => ({ MessageId: m.id, ReceiptHandle: m.rh, MD5OfBody: etag(m.b).slice(1, -1), Body: m.b })) : null };
  });
  op('sqs delete-message', 'queue-url receipt-handle', c => { const q = queue(c), i = q.msg.findIndex(m => m.rh === c.p('receipt-handle')); if (i < 0) fail('ReceiptHandleIsInvalid', 'The input receipt handle is invalid.'); q.msg.splice(i, 1); });
  op('sqs change-message-visibility', 'queue-url receipt-handle visibility-timeout', c => { const m = queue(c).msg.find(x => x.rh === c.p('receipt-handle')) || unsure('message'); m.until = c.S.t + Number(c.p('visibility-timeout')); });
  op('sqs purge-queue', 'queue-url', c => { queue(c).msg = []; });
  op('sqs delete-queue', 'queue-url', c => { queue(c); c.drop('qu', c.act.q); });
  const topic = c => { const n = c.p('topic-arn').split(':').pop(), t = c.S.r['to:' + n]; if (!t) fail('NotFound', 'Topic does not exist'); c.see('to:' + n); return [n, t]; };
  op('sns create-topic', 'name', c => { const n = c.p('name'); if (!c.S.r['to:' + n]) c.put('to', n, { subs: [] }); return { TopicArn: arn('sns', n) }; });
  op('sns list-topics', '', c => ({ Topics: c.all('to').map(([n]) => ({ TopicArn: arn('sns', n) })) }));
  op('sns subscribe', 'topic-arn protocol', c => { const [n, t] = topic(c), s = { id: c.id('uuid'), p: c.p('protocol'), to: c.p('notification-endpoint') }; if (s.p === 'sqs') { const q = s.to.split(':').pop(); if (!c.S.r['qu:' + q]) unsure('file absente'); c.see('qu:' + q); } t.subs.push(s); return { SubscriptionArn: s.p === 'email' ? 'pending confirmation' : `${arn('sns', n)}:${s.id}` }; });
  op('sns list-subscriptions-by-topic', 'topic-arn', c => { const [n, t] = topic(c); return { Subscriptions: t.subs.map(s => ({ SubscriptionArn: s.p === 'email' ? 'PendingConfirmation' : `${arn('sns', n)}:${s.id}`, Owner: ACC, Protocol: s.p, Endpoint: s.to, TopicArn: arn('sns', n) })) }; });
  op('sns publish', 'message', c => {
    const [n, t] = topic(c), id = c.id('uuid'); c.act.fan = [];
    t.subs.filter(s => s.p === 'sqs').forEach(s => { const q = s.to.split(':').pop(); if (!c.S.r['qu:' + q]) return; drop(c, c.S.r['qu:' + q], JSON.stringify({ Type: 'Notification', MessageId: id, TopicArn: arn('sns', n), ...(c.has('subject') ? { Subject: c.p('subject') } : {}), Message: c.p('message') }, null, 2), n); c.act.fan.push(q); c.see('qu:' + q); });
    return { MessageId: id };
  });
  op('sns unsubscribe', 'subscription-arn', c => { const [n, id] = c.p('subscription-arn').split(':').slice(-2), t = c.S.r['to:' + n], i = t ? t.subs.findIndex(s => s.id === id) : -1; if (i < 0) unsure('abonnement'); t.subs.splice(i, 1); c.see('to:' + n); });

  // Journaux, métriques, alarmes
  const noLog = () => 'The specified log group does not exist.', logs = c => c.get('lg', 'log-group-name', 'ResourceNotFoundException', noLog);
  op('logs create-log-group', 'log-group-name', c => { const n = c.p('log-group-name'); if (c.S.r['lg:' + n]) fail('ResourceAlreadyExistsException', 'The specified log group already exists'); c.put('lg', n, { st: [], ev: [] }); });
  op('logs create-log-stream', 'log-group-name log-stream-name', c => { const g = logs(c), n = c.p('log-stream-name'); if (g.st.includes(n)) fail('ResourceAlreadyExistsException', 'The specified log stream already exists'); g.st.push(n); });
  op('logs describe-log-streams', 'log-group-name', c => ({ logStreams: logs(c).st.map(logStreamName => ({ logStreamName })) }));
  op('logs put-log-events', 'log-group-name log-stream-name log-events', c => { const g = logs(c), s = c.p('log-stream-name'); if (!g.st.includes(s)) fail('ResourceNotFoundException', 'The specified log stream does not exist.'); c.list('log-events').map(x => c.parse(x)).forEach(e => g.ev.push({ s, m: e.message, t: Number(e.timestamp) })); return { nextSequenceToken: String(g.ev.length).padStart(56, '0'), rejectedLogEventsInfo: null }; });
  op('logs filter-log-events', 'log-group-name', c => { const g = logs(c), p = (c.p('filter-pattern') || '').replace(/^"|"$/g, ''); if (/[[{?-]/.test(p)) unsure('motif'); const L = g.ev.filter(e => p.split(/\s+/).every(w => e.m.includes(w)) && (!c.has('log-stream-names') || c.list('log-stream-names').includes(e.s))); c.act.hit = L.map(e => g.ev.indexOf(e)); return { events: L.map((e, i) => ({ logStreamName: e.s, timestamp: e.t, message: e.m, eventId: String(i) })), searchedLogStreams: [] }; });
  op('logs put-retention-policy', 'log-group-name retention-in-days', c => { const d = Number(c.p('retention-in-days')); if (![1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653].includes(d)) unsure('durée refusée par AWS'); logs(c).keep = d; });
  op('logs delete-retention-policy', 'log-group-name', c => { delete logs(c).keep; });
  op('logs describe-log-groups', '', c => ({ logGroups: c.all('lg').map(([n, g]) => { c.see('lg:' + n); return { logGroupName: n, creationTime: 1796896800000, retentionInDays: g.keep || null, metricFilterCount: 0, arn: arn('logs', `log-group:${n}:*`), storedBytes: g.ev.reduce((s, e) => s + e.m.length, 0) }; }) }));
  op('logs delete-log-group', 'log-group-name', c => { logs(c); c.drop('lg', c.p('log-group-name')); });
  op('logs tail', '', c => { const n = c.free[0], g = c.S.r['lg:' + n]; if (!g || g.ev.some(e => !e.line)) unsure('journal'); c.see('lg:' + n); return { raw: g.ev.map(e => e.m).join('\n') + '\n' }; });
  op('cloudwatch put-metric-data', 'namespace', c => { const n = c.p('namespace') + '/' + c.p('metric-name'), m = c.S.r['me:' + n] || c.put('me', n, { unit: c.p('unit') || 'None', pts: [] }); m.pts.push(Number(c.p('value'))); c.see('me:' + n); });
  op('cloudwatch list-metrics', '', c => ({ Metrics: c.all('me').map(([n]) => n.split('/')).filter(([a]) => !c.has('namespace') || a === c.p('namespace')).map(([Namespace, MetricName]) => { c.see(`me:${Namespace}/${MetricName}`); return { Namespace, MetricName, Dimensions: [] }; }) }));
  op('cloudwatch put-metric-alarm', 'alarm-name evaluation-periods comparison-operator', c => { const n = c.p('alarm-name'), old = c.S.r['al:' + n]; c.put('al', n, { me: c.p('namespace') + '/' + c.p('metric-name'), stat: c.p('statistic'), per: Number(c.p('period')), th: Number(c.p('threshold')), op: c.p('comparison-operator'), s: old ? old.s : 'INSUFFICIENT_DATA', ...(c.has('alarm-actions') ? { to: c.p('alarm-actions') } : {}) }); });
  op('cloudwatch describe-alarms', '', c => { const L = c.all('al').filter(([n, a]) => (!c.has('alarm-names') || c.list('alarm-names').includes(n)) && (!c.has('state-value') || a.s === c.p('state-value'))); L.forEach(([n]) => c.see('al:' + n)); return { MetricAlarms: L.map(([n, a]) => ({ AlarmName: n, AlarmArn: arn('cloudwatch', 'alarm:' + n), ActionsEnabled: true, AlarmActions: a.to ? [a.to] : [], StateValue: a.s, StateReason: a.why || 'Unchecked: Initial alarm creation', MetricName: a.me.split('/')[1], Namespace: a.me.split('/')[0], Statistic: a.stat, Period: a.per, EvaluationPeriods: 1, Threshold: new X.Real(a.th), ComparisonOperator: a.op })), CompositeAlarms: [] }; });
  op('cloudwatch set-alarm-state', 'alarm-name state-value state-reason', c => { const a = c.get('al', 'alarm-name', 'ResourceNotFound', () => 'Unknown'); a.s = c.p('state-value'); a.why = c.p('state-reason'); });
  op('cloudwatch delete-alarms', 'alarm-names', c => c.list('alarm-names').forEach(n => c.drop('al', n)));

  // Configuration, secrets, clés
  const param = (c, n, p, clear) => ({ Name: n, Type: p.type, Value: p.type === 'SecureString' && !clear ? 'AQICAHhK3pL9…(texte chiffré)' : p.v.at(-1), Version: p.v.length, LastModifiedDate: 1796896800.5, ARN: arn('ssm', 'parameter' + n), DataType: 'text' });
  op('ssm put-parameter', 'name value', c => { const n = c.p('name'), old = c.S.r['pa:' + n]; if (old && !c.has('overwrite')) fail('ParameterAlreadyExists', 'The parameter already exists. To overwrite this value, set the overwrite option in the request to true.'); if (old) { old.v.push(c.p('value')); c.see('pa:' + n); } else c.put('pa', n, { type: c.p('type') || unsure('sans --type'), v: [c.p('value')] }); return { Version: c.S.r['pa:' + n].v.length, Tier: 'Standard' }; });
  const noParam = c => { const n = c.p('name'); if (!c.S.r['pa:' + n]) fail('ParameterNotFound', `Parameter ${n} not found.`); c.see('pa:' + n); return c.S.r['pa:' + n]; };
  op('ssm get-parameter', 'name', c => ({ Parameter: param(c, c.p('name'), noParam(c), c.has('with-decryption')) }));
  op('ssm get-parameters-by-path', 'path', c => { const root = c.p('path').replace(/\/$/, '') + '/', L = c.all('pa').filter(([n]) => n.startsWith(root) && (c.has('recursive') || !n.slice(root.length).includes('/'))).sort((a, b) => (a[0] < b[0] ? -1 : 1)); L.forEach(([n]) => c.see('pa:' + n)); return { Parameters: L.map(([n, p]) => param(c, n, p, c.has('with-decryption'))) }; });
  op('ssm get-parameter-history', 'name', c => { const p = noParam(c); if (p.type === 'SecureString') unsure('historique chiffré'); return { Parameters: p.v.map((Value, i) => ({ Name: c.p('name'), Type: p.type, Value, Version: i + 1, Labels: [] })) }; });
  op('ssm delete-parameter', 'name', c => { noParam(c); c.drop('pa', c.p('name')); });
  const secret = (c, dead) => { const n = c.p('secret-id'), s = c.S.r['se:' + n]; if (!s) fail('ResourceNotFoundException', "Secrets Manager can't find the specified secret."); if (s.del && !dead) fail('InvalidRequestException', "You can't perform this operation on the secret because it was marked for deletion."); c.see('se:' + n); return s; };
  const sarn = (n, s) => arn('secretsmanager', `secret:${n}-${s.sfx}`);
  op('secretsmanager create-secret', 'name', c => { const n = c.p('name'); if (c.S.r['se:' + n]) fail('ResourceExistsException', `The operation failed because the secret ${n} already exists.`); const s = c.put('se', n, { sfx: 'eMgQbZ', v: [{ id: c.id('uuid'), c: c.p('secret-string') }] }); return { ARN: sarn(n, s), Name: n, VersionId: s.v[0].id }; });
  op('secretsmanager put-secret-value', 'secret-id', c => { const s = secret(c), v = { id: c.id('uuid'), c: c.p('secret-string') }; s.v.push(v); return { ARN: sarn(c.p('secret-id'), s), Name: c.p('secret-id'), VersionId: v.id, VersionStages: ['AWSCURRENT'] }; });
  const stage = (s, i) => (i === s.v.length - 1 ? ['AWSCURRENT'] : i === s.v.length - 2 ? ['AWSPREVIOUS'] : null);
  op('secretsmanager get-secret-value', 'secret-id', c => { const s = secret(c), w = c.p('version-stage') || 'AWSCURRENT', i = s.v.findIndex((v, k) => (stage(s, k) || []).includes(w)); if (i < 0) fail('ResourceNotFoundException', `Secrets Manager can't find the specified secret value for staging label: ${w}`); c.act.hit = [i]; return { ARN: sarn(c.p('secret-id'), s), Name: c.p('secret-id'), VersionId: s.v[i].id, SecretString: s.v[i].c, VersionStages: [w], CreatedDate: 1796896800 }; });
  op('secretsmanager list-secret-version-ids', 'secret-id', c => { const s = secret(c); return { Versions: s.v.map((v, i) => ({ VersionId: v.id, VersionStages: stage(s, i), CreatedDate: 1796896800 })).filter(v => v.VersionStages), ARN: sarn(c.p('secret-id'), s), Name: c.p('secret-id') }; });
  op('secretsmanager delete-secret', 'secret-id', c => { const s = secret(c), d = Number(c.p('recovery-window-in-days') || 30), n = c.p('secret-id'); if (c.has('force-delete-without-recovery')) c.drop('se', n); else { if (d < 7 || d > 30) fail('InvalidParameterException', 'The RecoveryWindowInDays value must be between 7 and 30 days (inclusive).'); s.del = d; } return { ARN: sarn(n, s), Name: n, DeletionDate: 1796896800 + d * 86400 }; });
  op('secretsmanager restore-secret', 'secret-id', c => { const s = secret(c, true); delete s.del; return { ARN: sarn(c.p('secret-id'), s), Name: c.p('secret-id') }; });
  const kms = c => { const n = c.p('key-id'), id = /^alias\//.test(n) ? (c.all('ky').find(([, k]) => k.alias.includes(n)) || [])[0] : n, k = c.S.r['ky:' + id]; if (!k) fail('NotFoundException', /^alias\//.test(n) ? `Alias ${arn('kms', n)} is not found.` : `Key '${arn('kms', 'key/' + n)}' does not exist`); c.see('ky:' + id); return [id, k]; };
  const usable = (id, k) => { if (k.s === 'Disabled') fail('DisabledException', `${arn('kms', 'key/' + id)} is disabled.`); if (k.s === 'PendingDeletion') fail('KMSInvalidStateException', `${arn('kms', 'key/' + id)} is pending deletion.`); };
  // Un chiffrement pour rire : il suffit que le texte ne se lise pas
  const veil = s => s.replace(/[!-~]/g, x => String.fromCharCode(33 + (x.charCodeAt(0) - 33 + 47) % 94));
  op('kms create-key', '', c => { const id = c.id('uuid'); c.put('ky', id, { desc: c.p('description') || '', alias: [], s: 'Enabled' }); return { KeyMetadata: { AWSAccountId: ACC, KeyId: id, Arn: arn('kms', 'key/' + id), CreationDate: 1796896800.15, Enabled: true, Description: c.p('description') || '', KeyState: 'Enabled', KeyManager: 'CUSTOMER', KeySpec: 'SYMMETRIC_DEFAULT' } }; });
  op('kms describe-key', 'key-id', c => { const [id, k] = kms(c); return { KeyMetadata: { KeyId: id, Arn: arn('kms', 'key/' + id), Enabled: k.s === 'Enabled', Description: k.desc, KeyState: k.s, KeyManager: 'CUSTOMER', KeySpec: 'SYMMETRIC_DEFAULT' } }; });
  op('kms create-alias', 'alias-name target-key-id', c => { const k = c.get('ky', 'target-key-id', 'NotFoundException', x => `Key '${arn('kms', 'key/' + x)}' does not exist`); if (c.all('ky').some(([, x]) => x.alias.includes(c.p('alias-name')))) fail('AlreadyExistsException', `An alias with the name ${arn('kms', c.p('alias-name'))} already exists`); k.alias.push(c.p('alias-name')); });
  op('kms encrypt', 'key-id plaintext', c => { const [id, k] = kms(c); usable(id, k); return { CiphertextBlob: b64(`\u0001\u0002\u0003\u0000xJ${id}|${veil(c.blob('plaintext'))}`), KeyId: arn('kms', 'key/' + id), EncryptionAlgorithm: 'SYMMETRIC_DEFAULT' }; });
  op('kms decrypt', 'ciphertext-blob', c => { const [id, dark] = c.blob('ciphertext-blob').slice(6).split('|'), k = c.S.r['ky:' + id], clear = veil(dark || ''); if (!k || dark === undefined) fail('InvalidCiphertextException', ''); c.see('ky:' + id); usable(id, k); return { KeyId: arn('kms', 'key/' + id), Plaintext: b64(clear), EncryptionAlgorithm: 'SYMMETRIC_DEFAULT' }; });
  op('kms disable-key', 'key-id', c => { kms(c)[1].s = 'Disabled'; });
  op('kms enable-key', 'key-id', c => { const [id, k] = kms(c); if (k.s === 'PendingDeletion') usable(id, k); k.s = 'Enabled'; });
  op('kms schedule-key-deletion', 'key-id', c => { if (/^alias/.test(c.p('key-id'))) unsure('alias refusé'); const [id, k] = kms(c), d = Number(c.p('pending-window-in-days') || 30); if (d < 7 || d > 30) fail('ValidationException', 'PendingWindowInDays must be between 7 and 30 (inclusive)'); k.s = 'PendingDeletion'; k.d = d; return { KeyId: arn('kms', 'key/' + id), DeletionDate: 1796896800 + d * 86400, KeyState: 'PendingDeletion', PendingWindowInDays: d }; });
  op('kms cancel-key-deletion', 'key-id', c => { const [id, k] = kms(c); k.s = 'Disabled'; delete k.d; return { KeyId: arn('kms', 'key/' + id) }; });
  op('kms enable-key-rotation', 'key-id', c => { const [id, k] = kms(c); usable(id, k); k.rot = true; });
  op('kms get-key-rotation-status', 'key-id', c => { const [id, k] = kms(c); return { KeyRotationEnabled: !!k.rot, KeyId: arn('kms', 'key/' + id) }; });

  // CloudFormation : le modèle ne connaît que ce que les leçons déclarent
  function template(t) {
    const L = t.split('\n').filter(l => l.trim() && !/^\s*#/.test(l)), res = []; let cur = null, desc = null, inside = false;
    L.forEach(l => {
      const ind = l.search(/\S/), m = l.trim().match(/^([\w]+):\s*(.*)$/);
      if (!m) fail('ValidationError', 'Template format error: YAML not well-formed.');
      const v = m[2].replace(/^"|"$/g, '');
      if (ind === 0) { inside = m[1] === 'Resources'; if (m[1] === 'Description') desc = v; } else if (inside && ind === 2) res.push(cur = { id: m[1], props: {} }); else if (inside && ind === 4 && m[1] !== 'Properties') { if (m[1] === 'Type') cur.type = v; else cur[m[1]] = v; } else if (inside && ind === 6) cur.props[m[1]] = v;
    });
    if (!res.length) fail('ValidationError', 'Template format error: At least one Resources member must be defined.');
    return { desc, res };
  }
  const CFN = { 'AWS::S3::Bucket': ['bk', 'BucketName', () => ({ objs: {} })], 'AWS::SQS::Queue': ['qu', 'QueueName', () => ({ vis: 30, msg: [] })], 'AWS::SNS::Topic': ['to', 'TopicName', () => ({ subs: [] })] };
  const noStack = n => `Stack with id ${n} does not exist`, stack = c => c.get('st', 'stack-name', 'ValidationError', noStack), body = c => template(c.text(c.p('template-body')));
  const phys = r => ({ id: r.id, type: r.type, n: r.props[(CFN[r.type] || unsure('type ' + r.type))[1]] || unsure('nom de ressource'), ...(r.DeletionPolicy === 'Retain' ? { keep: true } : {}) });
  op('cloudformation validate-template', '', c => { const t = body(c); return { Parameters: [], Description: t.desc }; });
  op('cloudformation create-stack', 'stack-name', c => { const n = c.p('stack-name'), t = body(c); if (c.S.r['st:' + n]) fail('AlreadyExistsException', `Stack [${n}] already exists`); const res = t.res.map(phys); if (res.some(r => c.S.r[`${CFN[r.type][0]}:${r.n}`])) unsure('nom déjà pris'); res.forEach(r => { c.S.r[`${CFN[r.type][0]}:${r.n}`] = { ...CFN[r.type][2](), stack: n }; c.see(`${CFN[r.type][0]}:${r.n}`); }); const s = c.put('st', n, { id: c.id('uuid'), res, s: 'CREATE_COMPLETE', desc: t.desc }); return { StackId: arn('cloudformation', `stack/${n}/${s.id}`) }; });
  op('cloudformation update-stack', 'stack-name', c => {
    const n = c.p('stack-name'), s = stack(c), t = body(c), res = t.res.map(phys), key = r => `${CFN[r.type][0]}:${r.n}`;
    if (JSON.stringify(res) === JSON.stringify(s.res)) fail('ValidationError', 'No updates are to be performed.');
    res.filter(r => !s.res.some(o => key(o) === key(r))).forEach(r => { c.S.r[key(r)] = { ...CFN[r.type][2](), stack: n }; c.see(key(r)); }); s.res.filter(o => !res.some(r => key(o) === key(r))).forEach(o => { delete c.S.r[key(o)]; });
    s.res = res; s.s = 'UPDATE_COMPLETE'; return { StackId: arn('cloudformation', `stack/${n}/${s.id}`) };
  });
  op('cloudformation describe-stacks', '', c => { const L = c.has('stack-name') ? [[c.p('stack-name'), stack(c)]] : c.all('st'); return { Stacks: L.map(([n, s]) => ({ StackId: arn('cloudformation', `stack/${n}/${s.id}`), StackName: n, Description: s.desc, CreationTime: WHEN, StackStatus: s.s })) }; });
  op('cloudformation list-stack-resources', 'stack-name', c => { const s = stack(c); s.res.forEach(r => c.see(`${CFN[r.type][0]}:${r.n}`)); return { StackResourceSummaries: s.res.map(r => ({ LogicalResourceId: r.id, PhysicalResourceId: r.type === 'AWS::SQS::Queue' ? `https://sqs.${REGION}.amazonaws.com/${ACC}/${r.n}` : r.n, ResourceType: r.type, LastUpdatedTimestamp: WHEN, ResourceStatus: 'CREATE_COMPLETE' })) }; });
  op('cloudformation delete-stack', 'stack-name', c => { const n = c.p('stack-name'), s = c.S.r['st:' + n]; if (!s) return; s.res.forEach(r => { const k = `${CFN[r.type][0]}:${r.n}`, b = c.S.r[k]; if (r.keep) { if (b) delete b.stack; return; } if (b && b.objs && Object.keys(b.objs).length) unsure('bucket non vide'); delete c.S.r[k]; }); c.drop('st', n); });

  // Route 53
  const NS = ['ns-2048.awsdns-64.com', 'ns-2049.awsdns-65.net', 'ns-2050.awsdns-66.org', 'ns-2051.awsdns-67.co.uk'], full = n => (/\.$/.test(n) ? n : n + '.');
  const zone = (c, f = 'hosted-zone-id') => { const id = c.p(f).split('/').pop(), z = c.S.r['zo:' + id]; if (!z) fail('NoSuchHostedZone', `No hosted zone found with ID: ${id}`); c.see('zo:' + id); return [id, z]; };
  const hosted = (id, z) => ({ Id: '/hostedzone/' + id, Name: z.n, CallerReference: z.ref, Config: { PrivateZone: false }, ResourceRecordSetCount: z.rec.length + 2 });
  op('route53 create-hosted-zone', 'name caller-reference', c => { const id = c.id('zone'), z = c.put('zo', id, { n: full(c.p('name')), ref: c.p('caller-reference'), rec: [] }); return { Location: 'https://route53.amazonaws.com/2013-04-01/hostedzone/' + id, HostedZone: hosted(id, z), ChangeInfo: { Id: '/change/C1PA6795UKMFR9', Status: 'PENDING', SubmittedAt: WHEN }, DelegationSet: { NameServers: NS } }; });
  op('route53 list-hosted-zones', '', c => ({ HostedZones: c.all('zo').map(([id, z]) => hosted(id, z)) }));
  op('route53 get-hosted-zone', 'id', c => { const [id, z] = zone(c, 'id'); return { HostedZone: hosted(id, z), DelegationSet: { NameServers: NS } }; });
  op('route53 change-resource-record-sets', 'hosted-zone-id change-batch', c => {
    const [, z] = zone(c);
    c.json('change-batch').Changes.forEach(({ Action, ResourceRecordSet: r }) => {
      const n = full(r.Name), i = z.rec.findIndex(x => x.n === n && x.t === r.Type), rec = { n, t: r.Type, ttl: r.TTL, v: r.ResourceRecords.map(x => x.Value) };
      if (!n.endsWith(z.n)) fail('InvalidChangeBatch', `[RRSet with DNS name ${n} is not permitted in zone ${z.n}]`);
      if (Action === 'CREATE' && i >= 0) fail('InvalidChangeBatch', `[Tried to create resource record set [name='${n}', type='${r.Type}'] but it already exists]`);
      if (Action === 'DELETE') { if (i < 0) fail('InvalidChangeBatch', `[Tried to delete resource record set [name='${n}', type='${r.Type}'] but it was not found]`); z.rec.splice(i, 1); } else if (i < 0) z.rec.push(rec); else z.rec[i] = rec;
    });
    return { ChangeInfo: { Id: '/change/C2682N5HXP0BZ4', Status: 'PENDING', SubmittedAt: WHEN } };
  });
  op('route53 list-resource-record-sets', 'hosted-zone-id', c => { const [, z] = zone(c); return { ResourceRecordSets: [{ Name: z.n, Type: 'NS', TTL: 172800, ResourceRecords: NS.map(Value => ({ Value })) }, { Name: z.n, Type: 'SOA', TTL: 900, ResourceRecords: [{ Value: `${NS[0]}. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400` }] }, ...z.rec.map(r => ({ Name: r.n, Type: r.t, TTL: r.ttl, ResourceRecords: r.v.map(Value => ({ Value })) }))] }; });
  op('route53 delete-hosted-zone', 'id', c => { const [id, z] = zone(c, 'id'); if (z.rec.length) fail('HostedZoneNotEmpty', 'The specified hosted zone contains non-required resource record sets and so cannot be deleted.'); c.drop('zo', id); return { ChangeInfo: { Id: '/change/C3', Status: 'PENDING', SubmittedAt: WHEN } }; });

  // Tags, tous services confondus
  const ARN = { bk: n => 'arn:aws:s3:::' + n, qu: n => arn('sqs', n), in: n => arn('ec2', 'instance/' + n), vp: n => arn('ec2', 'vpc/' + n) };
  op('resourcegroupstaggingapi get-resources', '', c => { const F = c.has('tag-filters') ? c.list('tag-filters').map(x => c.parse(x)) : [], L = Object.entries(c.S.r).filter(([k, r]) => ARN[k.slice(0, 2)] && r.tags && F.every(f => r.tags.some(([a, b]) => a === f.Key && (!f.Values || f.Values.includes(b))))); L.forEach(([k]) => c.see(k)); return { PaginationToken: '', ResourceTagMappingList: L.map(([k, r]) => ({ ResourceARN: ARN[k.slice(0, 2)](k.slice(3)), Tags: tagsOf(r) })) }; });

  // Répartiteur de charge
  const last = s => s.split('/').slice(-2), byArn = (c, kind, f, code) => { const [n, id] = last(c.p(f)), r = c.S.r[`${kind}:${n}`]; if (!r || r.id !== id) fail(code, 'One or more ' + (kind === 'tg' ? 'target groups' : 'load balancers') + ' not found'); c.see(`${kind}:${n}`); return [n, r]; };
  const tgArn = (n, t) => arn('elasticloadbalancing', `targetgroup/${n}/${t.id}`), lbArn = (n, l) => arn('elasticloadbalancing', `loadbalancer/app/${n}/${l.id}`);
  const balancer = (c, n, l) => ({ LoadBalancerArn: lbArn(n, l), DNSName: `${n}-1.${REGION}.elb.amazonaws.com`, CreatedTime: WHEN, LoadBalancerName: n, Scheme: 'internet-facing', VpcId: c.S.r['sn:' + l.subs[0]].vpc, State: { Code: 'active' }, Type: 'application', AvailabilityZones: l.subs.map(s => ({ ZoneName: REGION + c.S.r['sn:' + s].az, SubnetId: s })), SecurityGroups: [], IpAddressType: 'ipv4' });
  op('elbv2 create-target-group', 'name', c => { const n = c.p('name'), t = c.put('tg', n, { id: c.id('arn'), port: Number(c.p('port')), proto: c.p('protocol'), path: c.p('health-check-path') || '/', to: [] }); return { TargetGroups: [{ TargetGroupArn: tgArn(n, t), TargetGroupName: n, Protocol: t.proto, Port: t.port, VpcId: c.p('vpc-id'), HealthCheckPath: t.path, TargetType: 'instance' }] }; });
  op('elbv2 describe-target-groups', '', c => ({ TargetGroups: c.all('tg').map(([n, t]) => { c.see('tg:' + n); return { TargetGroupArn: tgArn(n, t), TargetGroupName: n, Protocol: t.proto, Port: t.port, HealthCheckPath: t.path, TargetType: 'instance' }; }) }));
  op('elbv2 create-load-balancer', 'name', c => { const n = c.p('name'), subs = c.list('subnets'); if (new Set(subs.map(s => (c.S.r['sn:' + s] || unsure('sous-réseau')).az)).size < 2) fail('ValidationError', 'At least two subnets in two different Availability Zones must be specified'); const l = c.put('lb', n, { id: c.id('arn'), subs, on: [] }); return { LoadBalancers: [{ ...balancer(c, n, l), State: { Code: 'provisioning' } }] }; });
  op('elbv2 describe-load-balancers', '', c => { if (c.has('names')) c.list('names').forEach(n => { if (!c.S.r['lb:' + n]) fail('LoadBalancerNotFound', `Load balancers '[${n}]' not found`); }); return { LoadBalancers: c.all('lb').filter(([n]) => !c.has('names') || c.list('names').includes(n)).map(([n, l]) => { c.see('lb:' + n); return balancer(c, n, l); }) }; });
  op('elbv2 create-listener', 'load-balancer-arn default-actions', c => { const [n, l] = byArn(c, 'lb', 'load-balancer-arn', 'LoadBalancerNotFound'), a = c.json('default-actions'), port = Number(c.p('port')), proto = c.p('protocol'); if (l.on.some(x => x.port === port)) fail('DuplicateListener', 'A listener already exists on this port for this load balancer \'' + lbArn(n, l) + '\''); if (proto === 'HTTPS' && !c.has('certificates')) fail('ValidationError', 'A certificate must be specified for HTTPS listeners'); const tg = last(a.TargetGroupArn)[0]; l.on.push({ port, proto, tg }); c.see('tg:' + tg); return { Listeners: [{ ListenerArn: lbArn(n, l).replace('loadbalancer', 'listener') + '/' + c.id('arn'), LoadBalancerArn: lbArn(n, l), Port: port, Protocol: proto, DefaultActions: [a] }] }; });
  op('elbv2 register-targets', 'target-group-arn targets', c => { const [, t] = byArn(c, 'tg', 'target-group-arn', 'TargetGroupNotFound'); c.list('targets').map(x => c.parse(x)).forEach(x => { if (!c.S.r['in:' + x.Id]) fail('InvalidTarget', `The following targets are not in a running state and cannot be registered: '${x.Id}'`); if (!t.to.includes(x.Id)) t.to.push(x.Id); }); });
  op('elbv2 deregister-targets', 'target-group-arn targets', c => { const [, t] = byArn(c, 'tg', 'target-group-arn', 'TargetGroupNotFound'), out = c.list('targets').map(x => c.parse(x).Id); t.to = t.to.filter(x => !out.includes(x)); });
  op('elbv2 describe-target-health', 'target-group-arn', c => { const [n, t] = byArn(c, 'tg', 'target-group-arn', 'TargetGroupNotFound'), used = c.all('lb').some(([, l]) => l.on.some(x => x.tg === n)); return { TargetHealthDescriptions: t.to.map(Id => ({ Target: { Id, Port: t.port }, HealthCheckPort: String(t.port), TargetHealth: { State: !used || (c.S.r['in:' + Id] || {}).s !== 'running' ? 'unused' : 'healthy' } })) }; });

  // Lambda
  const noFn = n => `Function not found: ${arn('lambda', 'function:' + n)}`, fn = c => c.get('fn', 'function-name', 'ResourceNotFoundException', noFn);
  const lambda = (n, f) => ({ FunctionName: n, FunctionArn: arn('lambda', 'function:' + n), Runtime: f.rt, Role: f.role, Handler: f.h, Timeout: f.to, MemorySize: f.mem, State: 'Active', PackageType: 'Zip', Version: '$LATEST' });
  op('lambda create-function', 'function-name role', c => { const n = c.p('function-name'), z = c.p('zip-file').replace('fileb://', ''); if (c.S.r['fn:' + n]) fail('ResourceConflictException', `Function already exist: ${n}`); if (c.S.files[z] === undefined) unsure('archive absente'); return lambda(n, c.put('fn', n, { rt: c.p('runtime'), h: c.p('handler'), role: c.p('role'), mem: Number(c.p('memory-size') || 128), to: Number(c.p('timeout') || 3), warm: 0 })); });
  op('lambda get-function-configuration', 'function-name', c => lambda(c.p('function-name'), fn(c)));
  op('lambda update-function-configuration', 'function-name', c => { const f = fn(c); if (c.has('memory-size')) { const m = Number(c.p('memory-size')); if (m < 128 || m > 10240) unsure('mémoire'); f.mem = m; } if (c.has('timeout')) { const t = Number(c.p('timeout')); if (t < 1 || t > 900) unsure('durée'); f.to = t; } f.warm = 0; return lambda(c.p('function-name'), f); });
  op('lambda put-function-concurrency', 'function-name reserved-concurrent-executions', c => { const f = fn(c); f.cc = Number(c.p('reserved-concurrent-executions')); return { ReservedConcurrentExecutions: f.cc }; });
  op('lambda delete-function-concurrency', 'function-name', c => { delete fn(c).cc; });
  op('lambda delete-function', 'function-name', c => { fn(c); c.drop('fn', c.p('function-name')); });
  op('lambda invoke', 'function-name', c => {
    const n = c.p('function-name'), f = fn(c), out = c.free[0], src = c.S.files['app.py'] || '', P = c.has('payload') ? c.json('payload') : {}, m = src.match(/return \{"(\w+)": "([^"]*)" \+ event\["(\w+)"\]\}/) || unsure('code');
    if (!out) unsure('sans fichier de sortie');
    if (f.cc === 0) fail('TooManyRequestsException', 'Rate Exceeded.');
    const ok = P[m[3]] !== undefined, r = ok ? JSON.stringify({ [m[1]]: m[2] + P[m[3]] }).replace('":"', '": "') : `{"errorMessage": "'${m[3]}'", "errorType": "KeyError"}`, cold = !f.warm;
    c.act.cold = cold; c.act.event = P; c.act.reply = r;
    c.S.files[out] = r + '\n'; f.warm++;
    const L = c.S.r['lg:/aws/lambda/' + n] || (c.S.r['lg:/aws/lambda/' + n] = { st: ['1'], ev: [] }), D = [['8f5a…', 1.64, 98, 95.71], ['c21d…', 1.12, 2, 0]][cold ? 0 : 1];
    L.ev.push({ s: '1', line: 1, m: `REPORT RequestId: ${D[0]}  Duration: ${D[1]} ms  Billed Duration: ${D[2]} ms  Memory Size: ${f.mem} MB  Max Memory Used: 36 MB${cold ? `  Init Duration: ${D[3]} ms` : ''}` });
    c.see('lg:/aws/lambda/' + n);
    return { StatusCode: 200, FunctionError: ok ? null : 'Unhandled', ExecutedVersion: '$LATEST' };
  });

  // Auto Scaling : le groupe ramène toujours le nombre d'instances à la capacité souhaitée
  function level(c, n) {
    const g = c.S.r['as:' + n], t = c.S.r['lt:' + g.lt], on = () => g.ids.filter(id => (c.S.r['in:' + id] || {}).s === 'running');
    g.ids = on();
    while (g.ids.length > g.want) { const id = g.ids.shift(); c.S.r['in:' + id].s = 'terminated'; }
    while (g.ids.length < g.want) { const n1 = z => g.ids.filter(i => c.S.r['in:' + i].az === z).length, az = [...g.az].sort((a, b) => n1(a) - n1(b))[0], sub = (c.all('sn').find(([, s]) => s.def && s.az === az) || [])[0]; const id = boot(c, { ami: t.ami, type: t.type, sub, az, as: n }); g.ids.push(id); c.see('in:' + id); }
  }
  function refill(c, id) { const g = c.all('as').find(([, x]) => x.ids.includes(id)); if (g) { c.act.asg = g[0]; level(c, g[0]); } }
  const noAsg = () => 'AutoScalingGroup name not found - null', asg = c => c.get('as', 'auto-scaling-group-name', 'ValidationError', noAsg);
  op('autoscaling create-auto-scaling-group', 'auto-scaling-group-name min-size max-size', c => { const n = c.p('auto-scaling-group-name'), min = Number(c.p('min-size')), max = Number(c.p('max-size')), lt = c.json('launch-template').LaunchTemplateName; if (!c.S.r['lt:' + lt]) fail('ValidationError', 'You must use a valid fully-formed launch template. The specified launch template, with template name ' + lt + ', does not exist.'); if (c.S.r['as:' + n]) fail('AlreadyExists', `AutoScalingGroup by this name already exists - A group with the name ${n} already exists`); c.put('as', n, { lt, min, max, want: Number(c.p('desired-capacity') || min), az: c.list('availability-zones').map(z => z.slice(-1)), ids: [] }); level(c, n); });
  op('autoscaling describe-auto-scaling-groups', '', c => ({ AutoScalingGroups: c.all('as').map(([n, g]) => { c.see('as:' + n); return { AutoScalingGroupName: n, MinSize: g.min, MaxSize: g.max, DesiredCapacity: g.want, AvailabilityZones: g.az.map(z => REGION + z), HealthCheckType: 'EC2', Instances: g.ids.map(id => ({ InstanceId: id, InstanceType: c.S.r['in:' + id].type, AvailabilityZone: REGION + c.S.r['in:' + id].az, LifecycleState: 'InService', HealthStatus: 'Healthy' })) }; }) }));
  op('autoscaling set-desired-capacity', 'auto-scaling-group-name desired-capacity', c => { const g = asg(c), k = Number(c.p('desired-capacity')); if (k > g.max) fail('ValidationError', `New SetDesiredCapacity value ${k} is above max value ${g.max} for the AutoScalingGroup.`); if (k < g.min) fail('ValidationError', `New SetDesiredCapacity value ${k} is below min value ${g.min} for the AutoScalingGroup.`); g.want = k; level(c, c.p('auto-scaling-group-name')); });
  op('autoscaling update-auto-scaling-group', 'auto-scaling-group-name', c => { const g = asg(c); if (c.has('max-size')) g.max = Number(c.p('max-size')); if (c.has('min-size')) g.min = Number(c.p('min-size')); if (c.has('desired-capacity')) g.want = Number(c.p('desired-capacity')); g.want = Math.min(g.max, Math.max(g.min, g.want)); level(c, c.p('auto-scaling-group-name')); });
  op('autoscaling put-scaling-policy', 'auto-scaling-group-name policy-name', c => { const g = asg(c), t = c.json('target-tracking-configuration'); g.goal = t.TargetValue; return { PolicyARN: arn('autoscaling', `scalingPolicy:${c.id('uuid')}:autoScalingGroupName/${c.p('auto-scaling-group-name')}:policyName/${c.p('policy-name')}`), Alarms: ['AlarmHigh', 'AlarmLow'].map(a => ({ AlarmName: `TargetTracking-${c.p('auto-scaling-group-name')}-${a}-${c.id('uuid')}` })) }; });

  // ECS et EKS
  const noCl = () => 'Cluster not found.', cluster = c => c.get('cl', 'cluster', 'ClusterNotFoundException', noCl);
  const service = (c, n, s) => ({ serviceName: n, clusterArn: arn('ecs', 'cluster/' + c.p('cluster')), status: 'ACTIVE', desiredCount: s.want, runningCount: s.run, pendingCount: s.want - s.run, launchType: s.type, taskDefinition: arn('ecs', 'task-definition/' + s.td) });
  op('ecs create-cluster', '', c => { const n = c.p('cluster-name') || 'default'; if (!c.S.r['cl:' + n]) c.put('cl', n, { sv: {} }); return { cluster: { clusterArn: arn('ecs', 'cluster/' + n), clusterName: n, status: 'ACTIVE', registeredContainerInstancesCount: 0, runningTasksCount: 0, pendingTasksCount: 0, activeServicesCount: 0 } }; });
  op('ecs register-task-definition', 'family container-definitions', c => { const n = c.p('family'), d = c.json('container-definitions'), old = c.S.r['td:' + n]; const t = c.put('td', n, { rev: (old ? old.rev : 0) + 1, img: d[0].image, cpu: c.p('cpu'), mem: c.p('memory'), ports: (d[0].portMappings || []).map(p => p.containerPort) }); return { taskDefinition: { taskDefinitionArn: arn('ecs', `task-definition/${n}:${t.rev}`), family: n, networkMode: c.p('network-mode'), revision: t.rev, status: 'ACTIVE', requiresCompatibilities: c.has('requires-compatibilities') ? c.list('requires-compatibilities') : [], cpu: t.cpu, memory: t.mem } }; });
  op('ecs create-service', 'service-name', c => { const n = c.p('service-name'), C = cluster(c), t = c.p('task-definition').split(':')[0], T = c.S.r['td:' + t]; if (!T) fail('ClientException', 'TaskDefinition not found.'); if (C.sv[n]) fail('InvalidParameterException', 'Creation of service was not idempotent.'); const s = C.sv[n] = { want: Number(c.p('desired-count')), run: 0, type: c.p('launch-type') || 'EC2', td: `${t}:${T.rev}` }; c.see('td:' + t); const r = service(c, n, s); s.run = s.want; return { service: r }; });
  const svc = c => { const C = cluster(c), n = c.p('service'), s = C.sv[n]; if (!s) fail('ServiceNotFoundException', 'Service not found.'); return [C, n, s]; };
  op('ecs update-service', 'service', c => { const [, n, s] = svc(c); if (c.has('desired-count')) s.want = Number(c.p('desired-count')); if (c.has('task-definition')) { const t = c.p('task-definition').split(':')[0]; s.td = `${t}:${c.S.r['td:' + t].rev}`; } s.run = Math.min(s.run, s.want); const r = service(c, n, s); s.run = s.want; return { service: r }; });
  op('ecs describe-services', 'services', c => { const C = cluster(c); return { services: c.list('services').filter(n => C.sv[n]).map(n => service(c, n, C.sv[n])), failures: [] }; });
  op('ecs delete-service', 'service', c => { const [C, n, s] = svc(c); if (s.want && !c.has('force')) fail('InvalidParameterException', 'The service cannot be stopped while it is scaled above 0.'); const r = service(c, n, s); delete C.sv[n]; return { service: { ...r, status: 'DRAINING' } }; });
  op('ecs delete-cluster', 'cluster', c => { const C = cluster(c), n = c.p('cluster'); if (Object.keys(C.sv).length) fail('ClusterContainsServicesException', 'The Cluster cannot be deleted while Services are active.'); c.drop('cl', n); return { cluster: { clusterArn: arn('ecs', 'cluster/' + n), clusterName: n, status: 'INACTIVE', registeredContainerInstancesCount: 0, runningTasksCount: 0, pendingTasksCount: 0, activeServicesCount: 0 } }; });
  op('eks update-kubeconfig', 'name', c => { const n = c.p('name'), a = arn('eks', 'cluster/' + n); if (n !== 'k8s') fail2(c, 'ResourceNotFoundException', 'DescribeCluster', `No cluster found for name: ${n}.`); c.S.files['/root/.kube/config'] = `current-context: ${a}\n`; return { raw: `Added new context ${a} to /root/.kube/config\n` }; });
  const fail2 = (c, code, opn, msg) => { c.opName = opn; fail(code, msg); };

  // --- aws s3 : les commandes de haut niveau ---
  function s3(c, verb) {
    const A = c.free, U = u => { const m = /^s3:\/\/([^/]*)\/?(.*)$/.exec(u || ''); return m && { b: m[1], k: m[2] }; }, out = [], S = c.S, act = c.act, a = U(A[0]), b = U(A[1]);
    const err = (e, opn) => `An error occurred (${e.code}) when calling the ${opn} operation: ${e.message}`;
    const attempt = (f, label, opn) => { try { return f() || true; } catch (e) { if (!(e instanceof Refus)) throw e; act.err = { code: e.code, msg: e.message }; act.op = opn; c.errs.push(`${label} ${err(e, opn)}`); c.code = 1; return null; } };
    const rel = p => (p.startsWith('/') || p.startsWith('./') ? p : './' + p), dry = c.has('dryrun'), pre = dry ? '(dryrun) ' : '';
    act.moves = [];
    const go = (kind, from, to) => { act.moves.push({ kind, from, to }); if (!c.has('quiet') && !c.has('only-show-errors')) out.push(`${pre}${kind}: ${from}${to ? ' to ' + to : ''}`); };
    if (verb === 'mb') { act.op = 'CreateBucket'; if (attempt(() => make(c, a.b), `make_bucket failed: s3://${a.b}`, 'CreateBucket')) out.push('make_bucket: ' + a.b); return out; }
    if (verb === 'ls') {
      act.op = a && a.b ? 'ListObjectsV2' : 'ListBuckets';
      if (!a || !a.b) { c.all('bk').forEach(([n]) => { out.push(`2026-12-10 10:00:00 ${n}`); c.see('bk:' + n); }); return out; }
      const B = bucket(c, a.b), K = live(B).filter(k => k.startsWith(a.k)), seenDir = new Set(), human = c.has('human-readable'), files = []; let sum = 0;
      if (c.has('recursive')) files.push(...K.map(k => [k, k])); else K.forEach(k => { const r = k.slice(a.k.lastIndexOf('/') + 1), i = r.indexOf('/'); if (i >= 0) seenDir.add(r.slice(0, i + 1)); else files.push([k, r]); });
      [...seenDir].forEach(d => out.push(' '.repeat(27) + 'PRE ' + d));
      files.forEach(([k, n]) => { const v = top(B, k); sum += v.n; out.push(`2026-12-10 10:00:00 ${(human ? (v.n > 1023 ? unsure('taille') : `${v.n} Bytes`) : String(v.n)).padStart(10)} ${n}`); });
      if (c.has('summarize')) out.push('', 'Total Objects: ' + files.length, '   Total Size: ' + (human ? sum + ' Bytes' : sum));
      if (!out.length && a.k) c.code = 1;
      return out;
    }
    if (verb === 'rb') {
      act.op = 'DeleteBucket';
      const B = S.r['bk:' + a.b];
      if (c.has('force') && B) { live(B).forEach(k => { delObj(c, B, k); go('delete', `s3://${a.b}/${k}`); }); }
      if (attempt(() => { const X1 = bucket(c, a.b); if (Object.keys(X1.objs).length) fail('BucketNotEmpty', 'The bucket you tried to delete is not empty'); c.drop('bk', a.b); }, `remove_bucket failed: s3://${a.b}`, 'DeleteBucket')) out.push('remove_bucket: ' + a.b);
      return out;
    }
    if (verb === 'rm') {
      act.op = 'DeleteObject';
      const B = attempt(() => bucket(c, a.b), c.has('recursive') ? 'fatal error:' : `delete failed: ${A[0]}`, c.has('recursive') ? 'ListObjectsV2' : 'DeleteObject');
      if (!B) return out;
      (c.has('recursive') ? live(B).filter(k => k.startsWith(a.k)) : [a.k]).forEach(k => { if (!dry) delObj(c, B, k); go('delete', `s3://${a.b}/${k}`); });
      return out;
    }
    if (verb === 'presign') { act.op = null; act.offline = true; const t = Number(c.p('expires-in') || 3600); c.see('bk:' + a.b); act.link = { b: a.b, k: a.k, t }; return [`${HOST}/${a.b}/${a.k}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${KEY}%2F20261211%2F${REGION}%2Fs3%2Faws4_request&X-Amz-Date=20261211T080303Z&X-Amz-Expires=${t}&X-Amz-SignedHeaders=host&X-Amz-Signature=${etag(a.b + a.k + t).slice(1, 33)}${etag(a.k + t).slice(1, 33)}`]; }
    const send = (src, dst, text) => { if (dry) { go('upload', src, dst); return; } if (attempt(() => { putObj(c, bucket(c, U(dst).b), U(dst).k, text); }, `upload failed: ${src} to ${dst}`, 'PutObject')) go('upload', src, dst); };
    const fetch = (k, to, show) => { const v = top(S.r['bk:' + a.b], k); if (!dry) S.files[to] = v.c; go('download', `s3://${a.b}/${k}`, show); };
    if (verb === 'cp' || verb === 'mv') {
      act.op = b ? 'PutObject' : 'GetObject';
      if (b && a) {
        act.op = 'CopyObject'; const B = bucket(c, a.b), v = top(B, a.k); if (!v || c.has('recursive')) unsure('copie');
        const k = !b.k || /\/$/.test(b.k) ? b.k + a.k.split('/').pop() : b.k; putObj(c, bucket(c, b.b), k, v.c); if (verb === 'mv') delObj(c, B, a.k); go(verb === 'mv' ? 'move' : 'copy', A[0], `s3://${b.b}/${k}`); return out;
      }
      if (b) {
        if (A[0] === '-') { attempt(() => { putObj(c, bucket(c, b.b), b.k, c.stdin); }, `upload failed: - to ${A[1]}`, 'PutObject'); act.moves.push({ kind: 'upload', from: 'clavier', to: A[1] }); return out; }
        if (c.has('recursive')) { const root = A[0].replace(/\/$/, '') + '/'; Object.keys(S.files).filter(f => f.startsWith(root)).sort().forEach(f => send(f, `s3://${b.b}/${b.k}${f.slice(root.length)}`, S.files[f])); return out; }
        if (S.files[A[0]] === undefined) { c.errs.push('', `The user-provided path ${A[0]} does not exist.`); c.code = 255; act.op = null; act.offline = true; act.err = { code: 'fichier absent', msg: `The user-provided path ${A[0]} does not exist.` }; return out; }
        send(rel(A[0]), `s3://${b.b}/${!b.k || /\/$/.test(b.k) ? b.k + A[0].split('/').pop() : b.k}`, S.files[A[0]]); if (verb === 'mv') unsure('mv'); return out;
      }
      const B = S.r['bk:' + a.b];
      if (c.has('recursive')) unsure('cp --recursive depuis S3');
      if (!B || !top(B, a.k)) { act.op = 'HeadObject'; act.err = { code: '404', msg: 'Not Found' }; c.errs.push(A[1] === '-' ? `download failed: ${A[0]} to - An error occurred (404) when calling the HeadObject operation: Not Found` : `fatal error: An error occurred (404) when calling the HeadObject operation: Key "${a.k}" does not exist`); c.code = 1; if (B) c.see('bk:' + a.b); return out; }
      c.see('bk:' + a.b);
      if (A[1] === '-') { act.moves.push({ kind: 'download', from: A[0], to: 'écran' }); return [top(B, a.k).c.replace(/\n$/, '')]; }
      const to = A[1] === '.' ? a.k.split('/').pop() : A[1]; fetch(a.k, to, rel(to)); return out;
    }
    if (verb === 'sync') {
      act.op = 'ListObjectsV2';
      if (a && b) unsure('sync entre buckets');
      const B = attempt(() => bucket(c, (a || b).b), 'fatal error:', 'ListObjectsV2'); if (!B) return out;
      const root = (b ? A[0] : A[1]).replace(/\/$/, ''), P = (a || b).k ? (a || b).k.replace(/\/?$/, '/') : '', bn = (a || b).b, F = {}, R = {}, no = c.has('exclude') ? c.list('exclude') : [];
      Object.keys(S.files).filter(f => root === '.' ? !f.startsWith('/') : f.startsWith(root + '/')).forEach(f => { F[root === '.' ? f : f.slice(root.length + 1)] = S.files[f]; });
      live(B).filter(k => k.startsWith(P)).forEach(k => { R[k.slice(P.length)] = top(B, k).c; });
      const src = b ? F : R, dst = b ? R : F, ok = k => !no.some(p => glob(p, k)); act.same = Object.keys(src).filter(k => ok(k) && dst[k] === src[k]);
      if (!b && !Object.keys(F).length && !Object.keys(R).length) return out;
      const L = []; Object.keys(src).filter(k => ok(k) && dst[k] !== src[k]).forEach(k => L.push([k, 1])); if (c.has('delete')) Object.keys(dst).filter(k => ok(k) && src[k] === undefined).forEach(k => L.push([k, 0]));
      L.sort((x, y) => (x[0] < y[0] ? -1 : 1)).forEach(([k, up]) => { const far = `s3://${bn}/${P}${k}`, here = root === '.' ? k : `${root}/${k}`; if (up) { if (b) send(root === '.' ? './' + here : here, far, src[k]); else fetch(P + k, here, here); } else { if (b) { if (!dry) delObj(c, B, P + k); go('delete', far); } else { if (!dry) delete S.files[here]; go('delete', here); } } });
      return out;
    }
    return unsure('aws s3 ' + verb);
  }

  // --- La commande aws ---
  const USAGE = 'usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\naws: error: ';
  const BOOL = ['recursive', 'force', 'dryrun', 'delete', 'quiet', 'summarize', 'human-readable', 'with-decryption', 'overwrite', 'include-all-instances', 'force-delete-without-recovery', 'disable-api-termination', 'no-disable-api-termination', 'only-show-errors'];
  function aws(X1, args, stdin) {
    const S = X1.S, act = { k: 'aws', region: X1.env.AWS_DEFAULT_REGION || S.vars.AWS_DEFAULT_REGION || REGION, sink: X1.sink, verdicts: null }, P = {}, free0 = []; let i = 0;
    if (args[0] === '--version') { X1.acts.push({ k: 'local', what: 'version' }); return { out: 'aws-cli/1.29.85 Python/3.12.16\n', code: 0 }; }
    while (i < args.length) {
      const a = args[i];
      if (a.startsWith('--')) { const n = a.slice(2); P[n] = P[n] || []; i++; if (BOOL.includes(n)) continue; while (i < args.length && !args[i].startsWith('--')) { P[n].push(args[i++]); if (['query', 'output', 'region', 'endpoint-url', 'expires-in', 'exclude'].includes(n) || args[0] === 'lambda' && n === 'payload') break; } if (!P[n].length) throw new Usage(`argument ${a}: expected one argument`); } else { free0.push(a); i++; }
    }
    const [svcName, name, ...free] = free0, one = n => (P[n] || [])[0], format = one('output') || 'json';
    if (one('region')) act.region = one('region');
    Object.assign(act, { svc: svcName, name, query: one('query'), format, P, free });
    if (svcName === 'configure' && name === 'list') { act.k = 'local'; act.what = 'configure'; X1.acts.push(act); const env = act.region !== REGION; if (env || P.region) unsure('configuration'); return { out: ['      Name                    Value             Type    Location', '      ----                    -----             ----    --------', '   profile                <not set>             None    None', 'access_key     ****************MPLE              env    ', 'secret_key     ****************MPLE              env    ', `    region                ${REGION}              env    AWS_DEFAULT_REGION`].join('\n') + '\n', code: 0 }; }
    const c = {
      S, act, free, stdin, errs: [], code: 0, opName: null,
      p: n => { const v = one(n); return v === undefined ? undefined : /^file:\/\//.test(v) && !['template-body'].includes(n) ? c.text(v) : v; }, has: n => !!P[n], list: n => P[n] || [],
      text: v => { const p = v.replace(/^fileb?:\/\//, ''), t = p === v ? v : p in X1.fd ? X1.fd[p] : S.files[p]; if (t === undefined) { act.offline = true; throw new Usage2(`Error parsing parameter '--${Object.keys(P).find(n => P[n].includes(v))}': Unable to load paramfile ${v}: [Errno 2] No such file or directory: '${p}'`); } return t; },
      blob: n => c.text(one(n)),
      parse: v => { const t = c.text(v).trim(); if (/^[[{]/.test(t)) { try { return JSON.parse(t); } catch (e) { return unsure('JSON mal écrit'); } } return X.short(t); },
      json: n => c.parse((P[n] || []).join(' ')),
      id: k => mint(S, k), see: k => { if (!act.keys.includes(k)) act.keys.push(k); },
      all: k => Object.entries(S.r).filter(([x, r]) => x.startsWith(k + ':') && (GLOBAL.includes(k) || (r.rg || REGION) === act.region)).map(([x, r]) => [x.slice(3), r]),
      get: (k, n, code, msg) => { const id = c.p(n), r = S.r[`${k}:${id}`]; if (!r || !GLOBAL.includes(k) && (r.rg || REGION) !== act.region) fail(code, msg(id)); c.see(`${k}:${id}`); return r; },
      put: (k, n, r) => { if (!GLOBAL.includes(k) && act.region !== REGION) r.rg = act.region; S.r[`${k}:${n}`] = r; c.see(`${k}:${n}`); return r; },
      drop: (k, n) => { delete S.r[`${k}:${n}`]; c.see(`${k}:${n}`); }
    };
    act.keys = [];
    const done = r => { act.S = copy(S); act.out = r.out; act.code = r.code; X1.acts.push(act); return r; };
    try {
      if (svcName === 's3') { act.op = null; const out = s3(c, name); c.errs.forEach(l => X1.err(l)); return done({ out: out.length ? out.join('\n') + '\n' : '', code: c.code }); }
      const o = O[`${svcName} ${name}`] || unsure(`aws ${svcName} ${name}`);
      act.op = { 'logs tail': 'FilterLogEvents', 'eks update-kubeconfig': 'DescribeCluster' }[svc + ' ' + name] || camel(name);
      const miss = o.need.filter(n => !P[n] && !(name === 'invoke' && n === 'payload'));
      if (miss.length) { act.offline = true; act.miss = miss; act.err = { code: 'option manquante', msg: miss.map(m => '--' + m).join(', ') }; (USAGE + `the following arguments are required: ${miss.map(m => '--' + m).join(', ')}`).split('\n').forEach(l => X1.err(l)); return done({ out: '', code: 2 }); }
      const res = o.f(c) || {};
      if (res.raw) { act.raw = true; return done({ out: res.raw, code: 0 }); }
      act.res = res;
      act.val = act.query === undefined ? X.strip(res) : X.query(act.query, res);
      return done({ out: act.query === undefined && isObj(act.val) && !Object.keys(act.val).length ? '' : X.show(act.query === undefined ? act.val : clean(act.val), format, act.op), code: 0 });
    } catch (e) {
      if (e instanceof Usage2) { act.err = { code: 'fichier absent', msg: e.message }; X1.err(''); X1.err(e.message); return done({ out: '', code: 255 }); }
      if (!(e instanceof Refus)) throw e;
      if (c.opName) act.op = c.opName;
      act.err = { code: e.code, msg: e.message };
      X1.err(''); X1.err(`An error occurred (${e.code}) when calling the ${act.op} operation: ${e.message}`);
      return done({ out: '', code: 255 });
    }
  }
  class Usage2 extends Error {}
  const clean = v => (Array.isArray(v) ? v.map(clean) : v instanceof X.Real ? v : isObj(v) ? X.strip(v) : v);

  // --- Le shell : lecture ---
  function read(src) {
    let i = 0;
    const bad = () => unsure('shell : ' + src.slice(i, i + 20)), sp = () => { while (src[i] === ' ' || src[i] === '\t' || src[i] === '\\' && src[i + 1] === '\n') i += src[i] === '\\' ? 2 : 1; };
    function sub() { i++; const a = i, l = list(')'); if (src[i] !== ')') bad(); const s = src.slice(a, i); i++; return { l, s }; } // i sur « ( »
    function dollar(q) {
      if (src[i + 1] === '(') { i++; return { k: 'c', ...sub(), q }; }
      const m = /^\$(?:\{(\w+)(?:(##|%%|#|%)([^}]*))?\}|(\w+|\?))/.exec(src.slice(i));
      if (!m) { i++; return { k: 's', v: '$', q }; }
      i += m[0].length; return { k: 'v', n: m[1] || m[4], mod: m[2], pat: m[3], q };
    }
    function word() {
      const w = [], add = (v, q) => { const l = w[w.length - 1]; if (l && l.k === 's' && l.q === q) l.v += v; else w.push({ k: 's', v, q }); }, a = i;
      while (i < src.length) {
        const c = src[i];
        if (c === '\'') { const e = src.indexOf('\'', i + 1); if (e < 0) bad(); add(src.slice(i + 1, e), true); i = e + 1; } else if (c === '"') {
          i++; add('', true);
          while (src[i] !== '"') { if (i >= src.length) bad(); if (src[i] === '\\' && /["\\$`]/.test(src[i + 1])) { add(src[i + 1], true); i += 2; } else if (src[i] === '$') w.push(dollar(true)); else add(src[i++], true); }
          i++;
        } else if (c === '\\') { add(src[i + 1], true); i += 2; } else if (c === '$') w.push(dollar(false)); else if (c === '<' && src[i + 1] === '(') { i++; w.push({ k: 'p', ...sub() }); } else if (/[\s;|&()<>]/.test(c)) break; else { add(c, false); i++; }
      }
      w.src = src.slice(a, i); return w;
    }
    const peek = w => { sp(); return src.startsWith(w, i) && /[\s;]|$/.test(src[i + w.length] || ' ') && !/\w/.test(src[i + w.length] || ' '); };
    function command() {
      sp();
      if (peek('for')) {
        i += 3; sp(); const n = /^\w+/.exec(src.slice(i))[0]; i += n.length; sp(); if (!peek('in')) bad(); i += 2;
        const words = []; sp(); while (src[i] !== ';' && src[i] !== '\n') { words.push(word()); sp(); } i++; if (!peek('do')) bad(); i += 2;
        const body = list('done'); if (!peek('done')) bad(); i += 4; return { k: 'for', n, words, body, re: redirs() };
      }
      const set = [], words = [], re = []; const a = i;
      for (;;) {
        sp(); const r = redir(); if (r) { re.push(r); continue; }
        if (i >= src.length || /[;|&)\n]/.test(src[i])) break;
        const m = !words.length && /^(\w+)=/.exec(src.slice(i));
        if (m) { i += m[0].length; set.push([m[1], /[\s;|&)]/.test(src[i] || ' ') ? [] : word()]); continue; }
        const b = i; words.push(word()); if (i === b) bad();
      }
      return { k: 'cmd', set, words, re, src: src.slice(a, i).trim() };
    }
    function redir() { const m = /^(2>&1|2>|&>|>>|>|<(?!\())/.exec(src.slice(i)); if (!m) return null; i += m[0].length; if (m[1] === '2>&1') return { t: m[1] }; sp(); return { t: m[1], to: word() }; }
    function redirs() { const l = []; for (;;) { sp(); const r = redir(); if (!r) return l; l.push(r); } }
    function list(end) {
      const L = []; let link = ';';
      for (;;) {
        sp(); while (src[i] === '\n') { i++; sp(); }
        if (i >= src.length || end === ')' && src[i] === ')' || end === 'done' && peek('done')) return L;
        const pipe = [command()]; sp();
        while (src[i] === '|' && src[i + 1] !== '|') { i++; pipe.push(command()); sp(); }
        L.push({ link, pipe });
        if (src.startsWith('&&', i)) { link = '&&'; i += 2; } else if (src.startsWith('||', i)) { link = '||'; i += 2; } else if (src[i] === ';' || src[i] === '\n') { link = ';'; i++; } else if (i < src.length && !(end === ')' && src[i] === ')')) bad();
      }
    }
    const l = list('');
    if (i < src.length) bad();
    return l;
  }

  // --- Le shell : exécution ---
  const lines = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; }, ends = l => (l.length ? l.join('\n') + '\n' : '');
  const inTree = (files, dir) => { // tree
    const root = {}, put = (o, parts) => { if (parts.length === 1) o[parts[0]] = null; else put(o[parts[0]] = o[parts[0]] || {}, parts.slice(1)); }; let d = 0, f = 0; const out = [dir];
    Object.keys(files).filter(p => p.startsWith(dir + '/')).forEach(p => put(root, p.slice(dir.length + 1).split('/')));
    (function walk(o, gap) { Object.keys(o).sort().forEach((n, i, a) => { const end = i === a.length - 1; out.push(`${gap}${end ? '└── ' : '├── '}${n}`); if (o[n]) { d++; walk(o[n], gap + (end ? '    ' : '│\u00a0\u00a0 ')); } else f++; }); })(root, '');
    const s = (n, w) => `${n} ${n === 1 ? w[0] : w[1]}`;
    return [...out, '', `${s(d + 1, ['directory', 'directories'])}, ${s(f, ['file', 'files'])}`];
  };
  const JOBS = {
    echo: (X1, a) => { const n = a[0] === '-n'; return (n ? a.slice(1) : a).join(' ') + (n ? '' : '\n'); },
    cat: (X1, a, inp) => (a.length ? a.map(p => { const t = X1.S.files[p]; if (t === undefined) { X1.err(`cat: ${p}: No such file or directory`); X1.code = 1; return ''; } return t; }).join('') : inp),
    wc: (X1, a, inp) => { const n = { '-l': (inp.match(/\n/g) || []).length, '-w': inp.split(/\s+/).filter(Boolean).length, '-c': bytes(inp) }[a[0]]; if (n === undefined) unsure('wc'); return n + '\n'; },
    cut: (X1, a, inp) => { let d = '\t', f = null, ch = null; for (let i = 0; i < a.length; i++) { if (a[i] === '-d') d = a[++i]; else if (a[i].startsWith('-d')) d = a[i].slice(2); else if (a[i].startsWith('-f')) f = Number(a[i].slice(2) || a[++i]); else if (a[i].startsWith('-c')) ch = (a[i].slice(2) || a[++i]).split('-').map(Number); } return ends(lines(inp).map(l => (ch ? [...l].slice((ch[0] || 1) - 1, ch[1]).join('') : l.includes(d) ? l.split(d)[f - 1] || '' : l))); },
    sed: (X1, a, inp) => { const s = a.filter(x => x !== '-E' && x !== '-r'), m = /^s(.)((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1(g?)$/.exec(s[0]) || unsure('sed'); if (s.length > 1) { if (X1.S.files[s[1]] === undefined) unsure('sed'); inp = X1.S.files[s[1]]; } const re = new RegExp(a.length > s.length ? m[2] : m[2].replace(/([+(){}|])/g, '\\$1'), m[4]), to = m[3].replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1'); return ends(lines(inp).map(l => l.replace(re, to))); },
    tr: (X1, a, inp) => { const u = s => s.replace(/\\t/g, '\t').replace(/\\n/g, '\n'); if (a[0] === '-d') return [...inp].filter(c => !u(a[1]).includes(c)).join(''); if (u(a[0]).length !== 1) unsure('tr'); return inp.split(u(a[0])).join(u(a[1])); },
    sort: (X1, a, inp) => ends(lines(inp).sort((x, y) => (a.includes('-n') ? x - y : x < y ? -1 : x > y ? 1 : 0)).filter((x, i, l) => !a.includes('-u') || x !== l[i - 1])),
    uniq: (X1, a, inp) => ends(lines(inp).filter((x, i, l) => x !== l[i - 1])),
    tail: (X1, a, inp) => { const n = Number((a.join(' ').match(/\d+/) || [10])[0]); return ends(lines(inp).slice(-n)); },
    head: (X1, a, inp) => { const n = Number((a.join(' ').match(/\d+/) || [10])[0]); return ends(lines(inp).slice(0, n)); },
    grep: (X1, a, inp) => { const f = a.filter(x => /^-/.test(x)).join(''), [p, file] = a.filter(x => !/^-/.test(x)); if (/[^-civEo]/.test(f)) unsure('grep'); const re = new RegExp(p, f.includes('i') ? 'i' : ''), L = lines(file === undefined ? inp : X1.S.files[file] ?? unsure('grep')).filter(l => re.test(l) !== f.includes('v')); X1.code = L.length ? 0 : 1; return f.includes('c') ? L.length + '\n' : ends(L); },
    base64: (X1, a, inp) => (/^(-d|--decode)$/.test(a[0] || '') ? unb64(inp.replace(/\s/g, '')) : b64(inp) + '\n'),
    jq: (X1, a, inp) => { let raw = false, tight = false, str = false, f = null; a.forEach(x => { if (/^-[rcR]+$/.test(x)) { raw = raw || x.includes('r'); tight = tight || x.includes('c'); str = str || x.includes('R'); } else if (f === null) f = x; else unsure('jq'); }); if (!inp.trim()) return ''; let v; if (str) v = lines(inp).map(l => l); else { try { v = [JSON.parse(inp)]; } catch (e) { unsure('jq : entrée qui n’est pas du JSON'); } } return v.flatMap(x => X.jq(f || '.', x)).map(x => (raw && typeof x === 'string' ? x : tight || !(x && typeof x === 'object') ? JSON.stringify(x) : X.json(x, 2)) + '\n').join(''); },
    sleep: (X1, a) => { X1.S.t += Number(a[0]); X1.acts.push({ k: 'sleep', n: Number(a[0]), S: copy(X1.S) }); return ''; },
    date: (X1, a) => (a[0] === '+%s000' ? '1796896800000\n' : a[0] === '+%s' ? '1796896800\n' : unsure('date')),
    rm: (X1, a) => { a.filter(x => !/^-/.test(x)).forEach(p => { const L = Object.keys(X1.S.files).filter(f => f === p || a.some(x => /r/.test(x) && /^-/.test(x)) && f.startsWith(p + '/')); if (!L.length) { X1.err(`rm: cannot remove '${p}': No such file or directory`); X1.code = 1; } L.forEach(f => { delete X1.S.files[f]; }); X1.acts.push({ k: 'rm', p, S: copy(X1.S) }); }); return ''; },
    tree: (X1, a) => { X1.acts.push({ k: 'look', p: a[0], tree: true, S: copy(X1.S) }); return ends(inTree(X1.S.files, a[0])); },
    ls: (X1, a) => { const d = a[0]; if (/^-/.test(d || '')) unsure('ls'); const L = [...new Set(Object.keys(X1.S.files).filter(p => (d ? p.startsWith(d + '/') : p[0] !== '/')).map(p => (d ? p.slice(d.length + 1) : p).split('/')[0]))].sort(); return ends(L); },
    export: (X1, a) => { a.forEach(x => { const m = /^(\w+)=(.*)$/.exec(x) || unsure('export'); X1.S.vars[m[1]] = m[2]; X1.acts.push({ k: 'var', n: m[1], v: m[2], S: copy(X1.S) }); }); return ''; },
    curl: (X1, a) => {
      const u = a.find(x => /^https?:/.test(x)) || unsure('curl');
      if (u === 'http://169.254.169.254/latest/meta-data/spot/instance-action') { X1.acts.push({ k: 'meta', S: copy(X1.S) }); return '{"action": "terminate", "time": "2026-12-27T14:02:00Z"}\n'; }
      const m = u.match(/^http:\/\/127\.0\.0\.1:5000\/([^/]+)\/([^?]+)(\?.*X-Amz-Signature=(\w+))?/) || unsure('curl ' + u), b = X1.S.r['bk:' + m[1]], v = b && top(b, m[2]);
      if (!v) unsure('curl');
      const act = { k: 'curl', b: m[1], key: m[2], ok: !!m[3], S: copy(X1.S) }; X1.acts.push(act);
      if (!m[3]) return a.includes('-o') ? ((a.join(' ').includes('%{http_code}') ? '403' : '') + (/\\n/.test(a.join(' ')) ? '\n' : '')) : unsure('page de refus');
      return v.c;
    },
    true: () => '', python3: () => unsure('python3')
  };
  JOBS['/bin/echo'] = JOBS.echo;
  function execute(cmd, S0) {
    const X1 = { S: copy(S0), acts: [], fd: {}, env: {}, sink: { k: 'screen' }, screen: '', merge: null, code: 0 };
    X1.S.t = X1.S.t || 0;
    X1.err = l => { if (X1.merge) X1.merge.push(l + '\n'); else if (!X1.mute) X1.screen += l + '\n'; };
    const S = X1.S, aim = (sink, f) => { const old = X1.sink; X1.sink = sink; const r = f(); X1.sink = old; return r; };
    function part(p, sink) {
      if (p.k === 's') return p.v;
      if (p.k === 'v') { let v = X1.env[p.n] ?? S.vars[p.n] ?? (p.n === '?' ? String(X1.code) : ''); if (p.mod) { const g = p.pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'); if (p.mod === '##') v = v.replace(new RegExp('^' + g), ''); else if (p.mod === '%') { for (let i = v.length; i >= 0; i--) if (new RegExp('^' + g + '$').test(v.slice(i))) { v = v.slice(0, i); break; } } else unsure('${' + p.mod + '}'); } return v; }
      const out = aim(sink, () => runList(p.l, ''));
      if (p.k === 'c') return out.replace(/\n+$/, '');
      const name = '/dev/fd/' + (63 - Object.keys(X1.fd).length); X1.fd[name] = out; return name;
    }
    function expand(w, sink) { // découpage des mots non protégés
      const out = ['']; let some = w.some(p => p.q || p.k === 'p' || p.k === 's' && p.v);
      w.forEach(p => { const v = part(p, sink); if (p.q || p.k === 's' || p.k === 'p') { out[out.length - 1] += v; return; } const f = v.split(/[ \t\n]+/); if (v) { out[out.length - 1] += f[0]; f.slice(1).forEach(x => out.push(x)); if (v.trim()) some = true; } });
      return some ? out.filter((x, i) => x !== '' || w.some(p => p.q) && i === 0) : [];
    }
    const flat = (w, sink) => w.map(p => part(p, sink)).join('');
    function runCmd(c, stdin) {
      const re = c.re || [], to = re.find(r => r.t === '>' || r.t === '>>'), both = re.some(r => r.t === '2>&1'), mute = re.some(r => r.t === '2>' || r.t === '&>'), file = to && flat(to.to, { k: 'arg' }), from = re.find(r => r.t === '<');
      if (from) stdin = S.files[flat(from.to, { k: 'arg' })] ?? unsure('fichier lu');
      const sink = to ? { k: file === '/dev/null' ? 'null' : 'file', p: file } : X1.sink, wasMerge = X1.merge, wasMute = X1.mute;
      if (both) X1.merge = []; if (mute) X1.mute = true;
      X1.code = 0;
      let out = aim(sink, () => (c.k === 'for' ? loop(c, stdin) : simple(c, stdin)));
      if (both) { out = X1.merge.join('') + out; X1.merge = wasMerge; } X1.mute = wasMute;
      if (!to) return out;
      if (file !== '/dev/null') { S.files[file] = (to.t === '>>' ? S.files[file] || '' : '') + out; X1.acts.push({ k: 'write', p: file, S: copy(S) }); }
      return '';
    }
    const loop = (c, stdin) => { let out = ''; c.words.flatMap(w => expand(w, { k: 'loop', n: c.n })).forEach((v, i, a) => { S.vars[c.n] = v; X1.turn = { n: c.n, v, i, of: a.length }; out += runList(c.body, stdin); }); delete S.vars[c.n]; X1.turn = null; return out; };
    function simple(c, stdin) {
      if (!c.words.length) { c.set.forEach(([n, w]) => { const v = flat(w, { k: 'var', n }); S.vars[n] = v; X1.acts.push({ k: 'var', n, v, S: copy(S) }); }); return ''; }
      const env = X1.env; X1.env = { ...env, ...Object.fromEntries(c.set.map(([n, w]) => [n, flat(w, { k: 'arg' })])) };
      const words = []; let flag = null;
      c.words.forEach(w => { const a = expand(w, { k: 'arg', of: flag }); a.forEach(x => words.push(x)); if (/^--/.test(a[0] || '')) flag = a[0]; });
      const [name, ...args] = words; let r;
      if (name === 'aws') { let x; const n0 = X1.acts.length; try { x = aws(X1, args, stdin); } catch (e) { if (!(e instanceof Usage)) throw e; X1.err(''); (USAGE + e.message).split('\n').forEach(l => X1.err(l)); X1.acts.push({ k: 'aws', offline: true, svc: args[0], name: args[1], P: {}, free: [], keys: [], err: { code: 'option incomplète', msg: e.message }, out: '', sink: X1.sink, S: copy(S) }); x = { out: '', code: 2 }; } X1.code = x.code; r = x.out; const a = X1.acts[X1.acts.length - 1]; if (X1.acts.length > n0) { a.src = c.src; if (X1.turn) a.turn = { ...X1.turn }; if (!a.S) a.S = copy(S); } } else {
        const f = JOBS[name] || unsure('commande ' + name), at = X1.acts.length; r = f(X1, args, stdin);
        if (/^(cat)$/.test(name) && args.length && S.files[args[0]] !== undefined) X1.acts.push({ k: 'look', p: args[0], S: copy(S), sink: X1.sink });
        else if (/^(jq|sed|cut|tr|sort|wc|tail|head|grep|base64|uniq)$/.test(name) && stdin) X1.acts.push({ k: 'filter', name, args, in: stdin, out: r, S: copy(S), sink: X1.sink });
        else if (name === 'echo' && X1.sink.k === 'screen') X1.acts.push({ k: 'echo', out: r, S: copy(S), src: c.src, turn: X1.turn && { ...X1.turn } });
        X1.acts.slice(at).forEach(a => { a.src = a.src || c.src; });
      }
      X1.env = env;
      return r;
    }
    function runList(L, stdin) {
      let out = ''; const outer = X1.sink;
      L.forEach(({ link, pipe }) => {
        if (link === '&&' && X1.code || link === '||' && !X1.code) return;
        let data = stdin;
        pipe.forEach((c, i) => { const end = i === pipe.length - 1; data = aim(end ? outer : { k: 'pipe', to: (pipe[i + 1].words && pipe[i + 1].words[0] || {}).src }, () => runCmd(c, data)); if (!end) X1.piped = true; });
        if (outer.k === 'screen') X1.screen += data; else out += data;
      });
      return out;
    }
    const h = /^cat > (\S+) <<'?(\w+)'?\n([\s\S]*?\n)\2\s*$/.exec(cmd);
    if (h) { S.files[h[1]] = h[3]; X1.acts.push({ k: 'write', p: h[1], S: copy(S) }); } else runList(read(cmd), '');
    return X1;
  }
  // Ce que l'émulateur ou le papier fixent, et qui changerait d'un relevé à l'autre
  const LOOSE = /logs tail|kms encrypt|presign|get-parameter|date/;
  function run(cmd, S0) {
    try {
      const X1 = execute(cmd, S0);
      return { state: X1.S, out: X1.screen.replace(/\n+$/, '').split('\n').filter(l => l.trim()), acts: X1.acts, sure: true, exact: !LOOSE.test(cmd), code: X1.code };
    } catch (e) {
      if (!(e instanceof Unsure)) throw e;
      return { state: copy(S0), out: [], acts: [], sure: false, why: e.message, exact: false, code: 0 };
    }
  }
  // Un paquet venu de `from` vers le port d'une machine passe-t-il le groupe de sécurité ?
  const opens = (g, port, from) => (g ? g.in : []).find(r => r.port === port && within(from + '/32', r.cidr)) || null;
  // Un sous-réseau est public quand sa table de routage mène à une passerelle attachée
  function isPublic(S, id) { const s = S.r['sn:' + id]; if (!s) return false; if (s.def) return true; return Object.entries(S.r).some(([k, t]) => k.startsWith('rt:') && t.subs.includes(id) && t.routes.some(r => r[0] === '0.0.0.0/0' && S.r['ig:' + r[1]] && S.r['ig:' + r[1]].vpc === s.vpc)); }
  // Le réseau que chaque région offre d'office
  const defaults = S => { const v = mint(S, 'vpc'); S.r['vp:' + v] = { cidr: '172.31.0.0/16', def: true }; DEF.forEach((d, i) => { S.r['sn:' + mint(S, 'subnet')] = { vpc: v, cidr: d, az: ZONES[i], def: true }; }); return S; };
  return { run, decide, opens, isPublic, defaults, live, top, template, stage, copy, bytes, ACC, REGION, HOST, OPS: O, ARN };
})();
