import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = {
  metadataBase: new URL('https://hansung-helper.gyeongbin-38.workers.dev'),
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
  manifest: '/manifest.webmanifest',
  appleWebApp: { title: '졸업부기', statusBarStyle: 'default' },
  title: '졸업부기 | 졸업 요건 분석과 학사 정보 수집',
  description:
    '학교 정보를 자동으로 모아 졸업 요건 충족을 분석해드려요. 한성대학교 학생을 위한 비공식 학사 도우미.',
  openGraph: {
    siteName: '졸업부기',
    locale: 'ko_KR',
    type: 'website',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: '졸업부기 · 졸업 요건, 모아서 분석해드려요',
      },
    ],
  },
};
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1769ff' },
    { media: '(prefers-color-scheme: dark)', color: '#0e131d' },
  ],
  viewportFit: 'cover',
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        {/* 첫 페인트 전 data-theme을 심어 테마 플래시를 막는다 */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('hs-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
