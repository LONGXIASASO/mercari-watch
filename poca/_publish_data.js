/**
 * 把 poca/ 目录下的本轮档案发布到 poca-data 分支（供 Actions 的降价推送 workflow 回写推送基线）
 * 用 Git Trees API 一次提交，且只含一个 commit（等同 force push）
 * 用法：GH_TOKEN=xxx node poca/_publish_data.js
 */
const fs = require('fs');
const path = require('path');

const TOK = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '').trim();
const REPO = process.env.GITHUB_REPOSITORY || 'LONGXIASASO/mercari-watch';
const BRANCH = 'poca-data';
const API = 'https://api.github.com/repos/' + REPO;
const H = { Authorization: 'Bearer ' + TOK, Accept: 'application/vnd.github+json', 'User-Agent': 'poca-push' };

const FILES = ['data.json', 'state.json', 'pchg.json', 'darc.json', 'subat.txt'];

if (!TOK) { console.error('缺少 GH_TOKEN'); process.exit(1); }

(async () => {
  const entries = [];
  for (const f of FILES) {
    const p = path.join(__dirname, f);
    if (!fs.existsSync(p)) { console.log('  跳过（没有）', f); continue; }
    const blob = await fetch(API + '/git/blobs', {
      method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: fs.readFileSync(p).toString('base64'), encoding: 'base64' }),
    }).then(r => r.json());
    if (!blob.sha) { console.error('❌ blob 失败', f, JSON.stringify(blob).slice(0, 160)); process.exit(1); }
    entries.push({ path: f, mode: '100644', type: 'blob', sha: blob.sha });
    console.log('  blob ok', f, (fs.statSync(p).size / 1024).toFixed(0) + 'KB');
  }

  const tree = await fetch(API + '/git/trees', {
    method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tree: entries }),
  }).then(r => r.json());
  if (!tree.sha) { console.error('❌ tree 失败', JSON.stringify(tree).slice(0, 200)); process.exit(1); }

  const commit = await fetch(API + '/git/commits', {
    method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'poca notify state ' + new Date().toISOString(), tree: tree.sha, parents: [] }),
  }).then(r => r.json());
  if (!commit.sha) { console.error('❌ commit 失败', JSON.stringify(commit).slice(0, 200)); process.exit(1); }

  const ref = await fetch(API + '/git/refs/heads/' + BRANCH, {
    method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sha: commit.sha, force: true }),
  }).then(r => r.json());
  if (!ref.object) { console.error('❌ 更新分支失败', JSON.stringify(ref).slice(0, 200)); process.exit(1); }
  console.log('✅ 已回写 ' + BRANCH + ' → commit ' + commit.sha.slice(0, 8));
})();
