"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const client_1 = require("@prisma/client");
const config_1 = require("../src/config");
const prisma = new client_1.PrismaClient();
function browPaths(brows) {
    switch (brows) {
        case 'angry':
            return ['M 115 135 L 185 150', 'M 285 135 L 215 150'];
        case 'sad':
            return ['M 115 150 L 185 130', 'M 285 150 L 215 130'];
        case 'raised':
            return ['M 120 125 Q 155 108 185 122', 'M 215 122 Q 245 108 280 125'];
        case 'asymmetric':
            return ['M 115 135 L 185 150', 'M 215 140 Q 245 125 280 140'];
        default:
            return ['M 120 140 Q 155 125 185 140', 'M 215 140 Q 245 125 280 140'];
    }
}
function mouthMarkup(mouth) {
    switch (mouth) {
        case 'smile':
            return '<path d="M 150 250 Q 200 300 250 250" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
        case 'frown':
            return '<path d="M 150 270 Q 200 230 250 270" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
        case 'open':
            return '<ellipse cx="200" cy="265" rx="28" ry="34" fill="#4a1515" stroke="#7a2e2e" stroke-width="4"/>';
        case 'angry':
            return '<path d="M 145 268 L 255 268 M 145 268 Q 145 275 150 278 M 255 268 Q 255 275 250 278" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
        case 'smirk':
            return '<path d="M 155 258 Q 205 285 255 248" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
        case 'wavy':
            return '<path d="M 150 262 Q 175 252 200 262 Q 225 272 250 262" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
        default:
            return '<path d="M 150 260 L 250 260" stroke="#7a2e2e" stroke-width="8" fill="none"/>';
    }
}
function faceSvg(o) {
    const [leftBrow, rightBrow] = browPaths(o.brows);
    const cheeks = o.cheek
        ? `<circle cx="135" cy="215" r="22" fill="${o.cheek}" opacity="0.5"/>
       <circle cx="265" cy="215" r="22" fill="${o.cheek}" opacity="0.5"/>`
        : '';
    const tear = o.tear
        ? '<path d="M 168 205 Q 172 220 168 232 Q 164 220 168 205 Z" fill="#60a5fa" opacity="0.85"/>'
        : '';
    const sweat = o.sweat
        ? '<ellipse cx="248" cy="118" rx="8" ry="12" fill="#93c5fd" opacity="0.8"/>'
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#1f2937"/>
  <ellipse cx="200" cy="210" rx="120" ry="150" fill="${o.skin}"/>
  ${cheeks}
  <circle cx="155" cy="180" r="${o.eyeR}" fill="#111"/>
  <circle cx="245" cy="180" r="${o.eyeR}" fill="#111"/>
  ${tear}
  ${sweat}
  <path d="${leftBrow}" stroke="#3b2a1a" stroke-width="6" fill="none"/>
  <path d="${rightBrow}" stroke="#3b2a1a" stroke-width="6" fill="none"/>
  <path d="M 200 185 L 190 230 L 210 230 Z" fill="#caa472"/>
  ${mouthMarkup(o.mouth)}
  <text x="200" y="385" font-family="sans-serif" font-size="16" fill="#9ca3af" text-anchor="middle">${o.label}</text>
</svg>`;
}
const SAMPLES = [
    {
        id: 'pair1',
        original: { skin: '#e0ac69', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair1 original' },
        modified: { skin: '#e0ac69', mouth: 'smile', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair1 modified' },
    },
    {
        id: 'pair2',
        original: { skin: '#c68642', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair2 original' },
        modified: { skin: '#c68642', mouth: 'neutral', brows: 'neutral', eyeR: 20, cheek: null, label: 'pair2 modified' },
    },
    {
        id: 'pair3',
        original: { skin: '#f1c27d', mouth: 'smile', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair3 original' },
        modified: { skin: '#f1c27d', mouth: 'smile', brows: 'neutral', eyeR: 14, cheek: '#e06666', label: 'pair3 modified' },
    },
    {
        id: 'pair4',
        original: { skin: '#e0ac69', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair4 original (neutral)' },
        modified: {
            skin: '#e0ac69',
            mouth: 'angry',
            brows: 'angry',
            eyeR: 14,
            cheek: '#e06666',
            label: 'pair4 modified (angry)',
        },
    },
    {
        id: 'pair5',
        original: { skin: '#d4a574', mouth: 'smile', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair5 original (happy)' },
        modified: {
            skin: '#d4a574',
            mouth: 'frown',
            brows: 'sad',
            eyeR: 14,
            cheek: null,
            tear: true,
            label: 'pair5 modified (sad)',
        },
    },
    {
        id: 'pair6',
        original: { skin: '#f1c27d', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair6 original (neutral)' },
        modified: {
            skin: '#f1c27d',
            mouth: 'open',
            brows: 'raised',
            eyeR: 22,
            cheek: null,
            sweat: true,
            label: 'pair6 modified (scared)',
        },
    },
    {
        id: 'pair7',
        original: { skin: '#c68642', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair7 original (neutral)' },
        modified: {
            skin: '#c68642',
            mouth: 'open',
            brows: 'raised',
            eyeR: 20,
            cheek: null,
            label: 'pair7 modified (surprised)',
        },
    },
    {
        id: 'pair8',
        original: { skin: '#e8b88a', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair8 original (neutral)' },
        modified: {
            skin: '#e8b88a',
            mouth: 'wavy',
            brows: 'asymmetric',
            eyeR: 16,
            cheek: null,
            label: 'pair8 modified (undefined)',
        },
    },
    {
        id: 'pair9',
        original: { skin: '#d4a574', mouth: 'neutral', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair9 original (neutral)' },
        modified: {
            skin: '#d4a574',
            mouth: 'wavy',
            brows: 'angry',
            eyeR: 12,
            cheek: null,
            label: 'pair9 modified (disgusted)',
        },
    },
    {
        id: 'pair10',
        original: { skin: '#f1c27d', mouth: 'smile', brows: 'neutral', eyeR: 14, cheek: null, label: 'pair10 original (happy)' },
        modified: {
            skin: '#f1c27d',
            mouth: 'smirk',
            brows: 'asymmetric',
            eyeR: 14,
            cheek: null,
            label: 'pair10 modified (contempt)',
        },
    },
];
function writeSamples() {
    const dir = node_path_1.default.join(config_1.config.dataDir, 'sample');
    node_fs_1.default.mkdirSync(dir, { recursive: true });
    const pairs = [];
    SAMPLES.forEach((s, i) => {
        const oName = `${s.id}_original.svg`;
        const mName = `${s.id}_modified.svg`;
        node_fs_1.default.writeFileSync(node_path_1.default.join(dir, oName), faceSvg(s.original), 'utf-8');
        node_fs_1.default.writeFileSync(node_path_1.default.join(dir, mName), faceSvg(s.modified), 'utf-8');
        pairs.push({ original: `sample/${oName}`, modified: `sample/${mName}`, order: i });
    });
    return pairs;
}
async function main() {
    // Reset annotation state and assignments across ALL datasets so the seed
    // gives a clean slate. Run sequentially in dependency order (regions/reviews
    // reference annotations) to avoid cascade races on SQLite.
    const delReviews = await prisma.review.deleteMany({});
    const delRegions = await prisma.region.deleteMany({});
    const delAnnotations = await prisma.annotation.deleteMany({});
    const delAssignments = await prisma.assignment.deleteMany({});
    const delDatasetAnnotators = await prisma.datasetAnnotator.deleteMany({});
    // eslint-disable-next-line no-console
    console.log(`Reset: usunieto ${delAnnotations.count} anotacji, ${delRegions.count} regionow, ` +
        `${delReviews.count} recenzji, ${delAssignments.count} przydzialow, ` +
        `${delDatasetAnnotators.count} czlonkow zespolu.`);
    const passwordHash = await bcryptjs_1.default.hash('password', 10);
    const [admin, reviewer, annotator] = await Promise.all([
        prisma.user.upsert({
            where: { email: 'admin@example.com' },
            update: {},
            create: { email: 'admin@example.com', name: 'Admin', role: 'ADMIN', passwordHash },
        }),
        prisma.user.upsert({
            where: { email: 'reviewer@example.com' },
            update: {},
            create: { email: 'reviewer@example.com', name: 'Reviewer', role: 'REVIEWER', passwordHash },
        }),
        prisma.user.upsert({
            where: { email: 'annotator@example.com' },
            update: {},
            create: { email: 'annotator@example.com', name: 'Annotator', role: 'ANNOTATOR', passwordHash },
        }),
    ]);
    const pairs = writeSamples();
    // Reset sample dataset if it exists (idempotent seed).
    await prisma.dataset.deleteMany({ where: { name: 'Sample dataset' } });
    const dataset = await prisma.dataset.create({
        data: {
            name: 'Sample dataset',
            rootDir: 'sample',
            manifestSource: null,
            pairs: { create: pairs.map((p) => ({ originalPath: p.original, modifiedPath: p.modified, order: p.order })) },
        },
        include: { pairs: true },
    });
    // Assign all sample pairs to the annotator + register team membership.
    await prisma.datasetAnnotator.upsert({
        where: { datasetId_userId: { datasetId: dataset.id, userId: annotator.id } },
        update: {},
        create: { datasetId: dataset.id, userId: annotator.id },
    });
    await prisma.$transaction(dataset.pairs.map((p) => prisma.assignment.upsert({
        where: { pairId_userId: { pairId: p.id, userId: annotator.id } },
        update: {},
        create: { pairId: p.id, userId: annotator.id, status: 'PENDING' },
    })));
    // eslint-disable-next-line no-console
    console.log('Seed complete.');
    // eslint-disable-next-line no-console
    console.log('Users (password = "password"): admin@example.com, reviewer@example.com, annotator@example.com');
    // eslint-disable-next-line no-console
    console.log(`Dataset "${dataset.name}" with ${dataset.pairs.length} pairs assigned to ${annotator.email}.`);
}
main()
    .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
})
    .finally(() => prisma.$disconnect());
