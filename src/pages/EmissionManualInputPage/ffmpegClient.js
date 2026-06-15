// 브라우저(ffmpeg.wasm) 기반 MP4 무손실 트림·결합 래퍼.
//
// - 단일 스레드 코어(@ffmpeg/core)를 자가 호스팅 경로(/ffmpeg)에서 로드 → COOP/COEP 불필요.
// - 입력은 WORKERFS 로 마운트(힙 복사 없음) → 400MB×N 입력도 메모리 부담 최소.
// - 트림/결합은 -c copy(무손실). 컷 지점은 키프레임으로 스냅된다.

import { FFmpeg, FFFSType } from '@ffmpeg/ffmpeg'

let ffmpeg = null
let loadPromise = null

// 현재 등록된 콜백(로드시 1회만 리스너를 붙이고, 실행마다 콜백을 교체한다)
let progressHandler = null
let logHandler = null

const BASE = import.meta.env.BASE_URL || '/'
const CORE_URL = `${BASE}ffmpeg/ffmpeg-core.js`
const WASM_URL = `${BASE}ffmpeg/ffmpeg-core.wasm`

export async function loadFfmpeg() {
  if (ffmpeg) return ffmpeg
  if (loadPromise) return loadPromise

  loadPromise = (async () => {
    const instance = new FFmpeg()
    instance.on('progress', (e) => {
      if (progressHandler) progressHandler(e)
    })
    instance.on('log', (e) => {
      if (logHandler) logHandler(e)
    })
    await instance.load({ coreURL: CORE_URL, wasmURL: WASM_URL })
    ffmpeg = instance
    return instance
  })()

  return loadPromise
}

function sanitize(name = '') {
  return name.replace(/'/g, '') // concat 리스트의 작은따옴표 깨짐 방지
}

// AVI 등 비-MP4 파일을 MP4로 변환한다.
//  - 1) 리먹스(-c copy): 컨테이너만 교체(빠름, 무손실). 코덱이 mp4 호환이면 성공.
//  - 2) 비디오 copy + 오디오 aac: 오디오만 비호환(PCM/AC3 등)일 때.
//  - 3) 전체 재인코딩(libx264/aac): 그래도 안 되면 마지막 수단(느림).
//  반환: Blob('video/mp4')
export async function convertToMp4({ file, onProgress, onLog }) {
  const instance = await loadFfmpeg()
  progressHandler = onProgress || null
  logHandler = onLog || null

  const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] || '.bin').toLowerCase()
  const inName = `input${ext}`
  const out = 'conv_out.mp4'

  try {
    await instance.unmount('/conv')
  } catch {
    /* noop */
  }
  try {
    await instance.createDir('/conv')
  } catch {
    /* noop */
  }
  await instance.mount(FFFSType.WORKERFS, { blobs: [{ name: inName, data: file }] }, '/conv')
  const src = `/conv/${inName}`

  const attempts = [
    ['-i', src, '-c', 'copy', '-movflags', '+faststart', out],
    ['-i', src, '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', out],
    ['-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart', out],
  ]

  try {
    let lastErr = null
    for (const args of attempts) {
      let ret = -1
      try {
        ret = await instance.exec(args)
      } catch (e) {
        lastErr = e
        ret = -1
      }
      if (ret === 0) {
        try {
          const data = await instance.readFile(out)
          if (data && data.length > 0) return new Blob([data], { type: 'video/mp4' })
        } catch (e) {
          lastErr = e
        }
      }
      try {
        await instance.deleteFile(out)
      } catch {
        /* 다음 시도 위해 정리 */
      }
    }
    throw lastErr || new Error('MP4 변환에 실패했습니다.')
  } finally {
    progressHandler = null
    logHandler = null
    try {
      await instance.unmount('/conv')
    } catch {
      /* noop */
    }
    try {
      await instance.deleteFile(out)
    } catch {
      /* noop */
    }
  }
}

// 트림+결합 실행.
//  files  : 전체 File 배열(클립 순서)
//  ranges : 출력에 포함할 조각들(순서대로) = [{ index, inSec, outSec, full }]
//           - full=true 면 해당 파일 전체(중간 클립) → 마운트 경로를 그대로 concat 참조
//           - full=false 면 [inSec, outSec] 트림(첫/마지막 클립)
//  반환    : Blob('video/mp4')
export async function trimConcat({ files, ranges, onProgress, onLog }) {
  if (!ranges || ranges.length === 0) throw new Error('출력할 구간이 없습니다.')

  const instance = await loadFfmpeg()
  progressHandler = onProgress || null
  logHandler = onLog || null

  const usedIdx = [...new Set(ranges.map((r) => r.index))]
  const blobs = usedIdx.map((i) => ({ name: `in${i}.mp4`, data: files[i] }))

  // 깨끗한 마운트 디렉터리 보장
  try {
    await instance.unmount('/in')
  } catch {
    /* 최초엔 마운트 없음 */
  }
  try {
    await instance.createDir('/in')
  } catch {
    /* 이미 존재 */
  }
  await instance.mount(FFFSType.WORKERFS, { blobs }, '/in')

  const temp = []
  try {
    const segPaths = []
    let segCounter = 0

    for (const r of ranges) {
      const src = `/in/in${r.index}.mp4`
      if (r.full) {
        segPaths.push(src)
        continue
      }
      const seg = `seg${segCounter++}.mp4`
      await instance.exec([
        '-ss',
        String(r.inSec),
        '-to',
        String(r.outSec),
        '-i',
        src,
        '-c',
        'copy',
        '-avoid_negative_ts',
        'make_zero',
        seg,
      ])
      segPaths.push(seg)
      temp.push(seg)
    }

    let outName = 'out.mp4'

    if (segPaths.length === 1) {
      const only = segPaths[0]
      if (only.startsWith('/in/')) {
        // 단일 전체 클립 → remux 복사
        await instance.exec(['-i', only, '-c', 'copy', outName])
        temp.push(outName)
      } else {
        outName = only // 단일 트림 결과가 곧 출력
      }
    } else {
      const list = segPaths.map((p) => `file '${sanitize(p)}'`).join('\n') + '\n'
      await instance.writeFile('list.txt', new TextEncoder().encode(list))
      temp.push('list.txt')
      await instance.exec([
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        'list.txt',
        '-c',
        'copy',
        '-fflags',
        '+genpts',
        outName,
      ])
      temp.push(outName)
    }

    const data = await instance.readFile(outName)
    return new Blob([data], { type: 'video/mp4' })
  } finally {
    progressHandler = null
    logHandler = null
    try {
      await instance.unmount('/in')
    } catch {
      /* noop */
    }
    for (const f of temp) {
      try {
        await instance.deleteFile(f)
      } catch {
        /* noop */
      }
    }
  }
}

// 편집본 MP4(Blob)의 오디오를 16kHz·모노·16-bit LE 헤더 없는 raw PCM 으로 추출.
//  반환: Blob('application/octet-stream') (s16le raw)
export async function extractPcm({ blob, onProgress, onLog }) {
  if (!blob) throw new Error('변환할 영상이 없습니다.')
  const instance = await loadFfmpeg()
  progressHandler = onProgress || null
  logHandler = onLog || null

  const inName = 'pcm_in.mp4'
  const out = 'out.pcm'
  try {
    await instance.unmount('/pcm')
  } catch {
    /* noop */
  }
  try {
    await instance.createDir('/pcm')
  } catch {
    /* noop */
  }
  await instance.mount(FFFSType.WORKERFS, { blobs: [{ name: inName, data: blob }] }, '/pcm')

  try {
    const ret = await instance.exec([
      '-i',
      `/pcm/${inName}`,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-f',
      's16le',
      '-acodec',
      'pcm_s16le',
      out,
    ])
    if (ret !== 0) throw new Error('PCM 변환에 실패했습니다(오디오 스트림 확인).')
    const data = await instance.readFile(out)
    return new Blob([data], { type: 'application/octet-stream' })
  } finally {
    progressHandler = null
    logHandler = null
    try {
      await instance.unmount('/pcm')
    } catch {
      /* noop */
    }
    try {
      await instance.deleteFile(out)
    } catch {
      /* noop */
    }
  }
}
