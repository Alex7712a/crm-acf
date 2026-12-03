interface BanderaPaisProps {
    pais?: string | null;
    tamano?: 'sm' | 'md' | 'lg';
    mostrarNombre?: boolean;
    className?: string;
  }
  
  const TAMANOS = {
    sm: 'w-4 h-3',
    md: 'w-5 h-3.5',
    lg: 'w-6 h-4',
  } as const;
  
  export function detectarCodigoPais(pais?: string | null): 'MX' | 'GT' | 'US' | 'NONE' {
    const texto = (pais || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  
    if (!texto || texto.includes('confirmar')) return 'NONE';
    if (texto.includes('guatemala') || texto === 'gt') return 'GT';
    if (texto.includes('mex') || texto === 'mx') return 'MX';
    if (
      texto.includes('ee. uu') ||
      texto.includes('eeuu') ||
      texto.includes('estados unidos') ||
      texto === 'us' ||
      texto === 'usa'
    ) {
      return 'US';
    }
    return 'NONE';
  }
  
  export default function BanderaPais({
    pais,
    tamano = 'md',
    mostrarNombre = false,
    className = '',
  }: BanderaPaisProps) {
    const codigo = detectarCodigoPais(pais);
    const dim = TAMANOS[tamano];
  
    const etiqueta =
      codigo === 'MX'
        ? 'México'
        : codigo === 'GT'
        ? 'Guatemala'
        : codigo === 'US'
        ? 'EE. UU.'
        : 'Por confirmar';
  
    const svgBandera = (() => {
      if (codigo === 'MX') {
        return (
          <svg
            viewBox="0 0 36 24"
            className={`${dim} rounded-[3px] border border-slate-200/90 shadow-2xs shrink-0`}
            aria-label="Bandera de México"
          >
            <rect width="12" height="24" x="0" fill="#006847" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#CE1126" />
            {/* Escudo Nacional estilizado */}
            <path d="M14.6 13.8c1.1 1.6 5.7 1.6 6.8 0" fill="none" stroke="#15803D" strokeWidth="1.2" strokeLinecap="round" />
            <ellipse cx="18" cy="11.3" rx="2.1" ry="2.4" fill="#78350F" />
            <path d="M16.2 10.2c1.2-.9 2.4-.9 3.6 0l-.7 1.7h-2.2z" fill="#92400E" />
            <circle cx="18" cy="9.4" r="0.7" fill="#D97706" />
          </svg>
        );
      }
  
      if (codigo === 'GT') {
        return (
          <svg
            viewBox="0 0 36 24"
            className={`${dim} rounded-[3px] border border-slate-200/90 shadow-2xs shrink-0`}
            aria-label="Bandera de Guatemala"
          >
            <rect width="12" height="24" x="0" fill="#4997D0" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#4997D0" />
            {/* Escudo de Armas estilizado */}
            <circle cx="18" cy="12" r="3.4" fill="none" stroke="#16A34A" strokeWidth="1.2" strokeDasharray="16 5" />
            <rect x="16.4" y="10.4" width="3.2" height="3.2" rx="0.5" fill="#FDE68A" stroke="#B45309" strokeWidth="0.6" />
            <path d="M16.8 9.4l1.2-1.2 1.2 1.2" fill="none" stroke="#15803D" strokeWidth="1.1" strokeLinecap="round" />
          </svg>
        );
      }
  
      if (codigo === 'US') {
        return (
          <svg
            viewBox="0 0 36 24"
            className={`${dim} rounded-[3px] border border-slate-200/90 shadow-2xs shrink-0`}
            aria-label="Bandera de Estados Unidos"
          >
            <rect width="36" height="24" fill="#FFFFFF" />
            <rect width="36" height="2.4" y="0" fill="#B22234" />
            <rect width="36" height="2.4" y="4.8" fill="#B22234" />
            <rect width="36" height="2.4" y="9.6" fill="#B22234" />
            <rect width="36" height="2.4" y="14.4" fill="#B22234" />
            <rect width="36" height="2.4" y="19.2" fill="#B22234" />
            <rect width="15" height="12.5" x="0" y="0" fill="#3C3B6E" />
            <circle cx="3" cy="3" r="0.8" fill="#FFFFFF" />
            <circle cx="7.5" cy="3" r="0.8" fill="#FFFFFF" />
            <circle cx="12" cy="3" r="0.8" fill="#FFFFFF" />
            <circle cx="5.2" cy="6.2" r="0.8" fill="#FFFFFF" />
            <circle cx="9.8" cy="6.2" r="0.8" fill="#FFFFFF" />
            <circle cx="3" cy="9.4" r="0.8" fill="#FFFFFF" />
            <circle cx="7.5" cy="9.4" r="0.8" fill="#FFFFFF" />
            <circle cx="12" cy="9.4" r="0.8" fill="#FFFFFF" />
          </svg>
        );
      }
  
      return (
        <span
          className="inline-flex items-center justify-center w-4 h-3 rounded-[3px] bg-slate-100 border border-slate-200 text-[8px] font-black text-slate-400 shrink-0"
          title="País por confirmar"
        >
          ?
        </span>
      );
    })();
  
    if (!mostrarNombre) {
      return <span className={`inline-flex items-center ${className}`}>{svgBandera}</span>;
    }
  
    return (
      <span className={`inline-flex items-center gap-1.5 ${className}`}>
        {svgBandera}
        <span>{etiqueta}</span>
      </span>
    );
  }