// Optional transport practice. Never use a rehearsal/reader directory here.
// No archive parser, provider, wallet, account, key material or network.
import {
  closeSync, constants as C, fstatSync, lstatSync, mkdirSync, openSync,
  opendirSync, readSync, writeFileSync
} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {basename} from 'node:path';

const layout = {
  ordinary: ['chain-id.json', 'blocks.ndjson', 'receipts.ndjson', 'proofs.ndjson', 'slots.ndjson'],
  earlier: [20, 21, 23, 24, 27, 28].map(n => 'slots-' + n + '.ndjson')
};

const areaName = /^caw-file-check\.[a-zA-Z0-9]{8}$/;
const validLabel = value => typeof value === 'string' && /^[a-f0-9]{8}$/.test(value);
const dirMode = 0o700, fileMode = 0o600;
const fdPath = fd => '/proc/self/fd/' + fd;
const scope = 'Practice files only. This cannot establish custody or authenticate anyone.';

class Stop extends Error {}
function need(ok, reason) {
  if (!ok) throw new Stop(reason);
}

// Tiny JSON and longer UTF-8 lines so a text editor, newline conversion,
// sequential reordering or a renamed extension is detectable. These are
// unrelated to the archive format, size and contents.
function practiceBytes(name, label) {
  if (name === 'chain-id.json') return Buffer.from(JSON.stringify('X' + label) + '\n');
  const rows = [];
  for (let i = 0; i < 80; i++) {
    const example = {practice: 'delivery only', label, name, row: i, text: '夜 · CAW · تمرین · ' + 'ABC'.repeat(300 + i)};
    rows.push(JSON.stringify(example));
  }
  return Buffer.from(rows.join('\n') + '\n');
}

function owned(stat, directory, device) {
  return stat.uid === process.getuid() && stat.dev === device &&
    (directory ? stat.isDirectory() : stat.isFile() && stat.nlink === 1) &&
    (stat.mode & 0o7777) === (directory ? dirMode : fileMode);
}

function openChecked(path, directory, device, run) {
  const before = lstatSync(path);
  need(owned(before,directory,device), 'use private folders (700) and single regular files (600)');
  const fd = openSync(path, C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK | (directory ? C.O_DIRECTORY : 0));
  try {
    const now = fstatSync(fd);
    need(owned(now,directory,device) && before.ino === now.ino, 'entry changed');
    return run(fd, now);
  } finally {
    closeSync(fd);
  }
}

function exactList(fd, names) {
  const stream = opendirSync(fdPath(fd), {bufferSize: 8});
  const found = [];
  try {
    for (let entry; (entry = stream.readSync()); ) {
      need(found.length < names.length, 'unexpected extra entry');
      found.push(entry.name);
    }
  } finally {
    stream.closeSync();
  }
  for (const file of names) need(found.includes(file), 'missing or renamed ' + file);
  need(found.length === names.length, 'unexpected extra entry');
}

function compareFile(path, expected, device) {
  openChecked(path, false, device, (fd, stat) => {
    need(stat.size === expected.length, 'length differs');
    const bytes = Buffer.alloc(expected.length);
    for (let offset = 0; offset < bytes.length;) {
      const n = readSync(fd,bytes,offset,bytes.length-offset,null);
      need(n > 0,'incomplete read');
      offset += n;
    }
    need(bytes.equals(expected) && fstatSync(fd).size === stat.size, 'bytes differ');
  });
}

// The caller works in a fresh, quiescent Linux scratch folder. All reads use
// fixed basenames under opened directory descriptors. Never print user paths,
// received content, filenames supplied by the transport or system errors.
function run(args) {
  const [mode, input] = args;
  const checking = mode === 'check';
  need(checking ? args.length === 2 && validLabel(input)
    : args.length === 1 && ['make','inbox'].includes(mode),
    'expected make, inbox, or check followed by the eight-character practice label');
  need(process.platform === 'linux' && typeof process.getuid === 'function' &&
    C.O_NOFOLLOW && C.O_DIRECTORY && C.O_NONBLOCK, 'use Linux');
  need(areaName.test(basename(process.cwd())), 'use the dedicated practice folder in the instructions');
  const device = lstatSync('.').dev;
  const label = mode === 'make' ? randomBytes(4).toString('hex') : input;
  let count = 0, total = 0;
  openChecked('.',true,device,root => {
    exactList(root, checking ? Object.keys(layout) : []);
    for (const [group,names] of Object.entries(layout)) {
      const folder = fdPath(root) + '/' + group;
      if (!checking) mkdirSync(folder, {mode:dirMode});
      openChecked(folder,true,device,fd => {
        if (checking) exactList(fd,names);
        if (mode === 'inbox') return;
        for (const file of names) {
          const path = fdPath(fd) + '/' + file;
          const bytes = practiceBytes(file,label);
          if (!checking) writeFileSync(path,bytes,{flag:'wx',mode:fileMode});
          try { compareFile(path,bytes,device); }
          catch (error) {
            const why = error instanceof Stop ? error.message : 'unreadable';
            throw new Stop(group + '/' + file + ' — ' + why);
          }
          count++;
          total += bytes.length;
        }
        exactList(fd,names);
      });
    }
    exactList(root,Object.keys(layout));
  });
  if (mode === 'inbox') return 'Empty private inbox ready for 5 ordinary and 6 earlier practice files.';
  need(count === 11,'file count');
  const result = count + ' files, ' + total + ' bytes.';
  return checking ? '11/11 names and contents match. ' + result :
    'Prepared ' + result + ' Practice label: ' + label;
}

try {
  console.log(scope);
  console.log(run(process.argv.slice(2)));
} catch (error) {
  console.error('STOP · ' + (error instanceof Stop ? error.message : 'check local paths, permissions and storage'));
  process.exitCode = 2;
}
