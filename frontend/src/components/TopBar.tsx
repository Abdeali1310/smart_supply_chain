export default function TopBar() {
    return (
        <div className="flex items-center gap-3 mb-10 animate-fade-up">
            <div className="w-9 h-9 bg-forest rounded-lg flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="#a8d5b5" strokeWidth="1.8">
                    <path d="M12 3C8 3 5 6 5 9c0 2.5 1.5 4.5 3.5 5.5L12 21l3.5-6.5C17.5 13.5 19 11.5 19 9c0-3-3-6-7-6z" />
                    <circle cx="12" cy="9" r="2" />
                </svg>
            </div>
            <div>
                <div className="font-display text-forest font-semibold text-base leading-tight tracking-tight">
                    ForestChain
                </div>
                <div className="font-mono text-ink-light text-[10px] tracking-widest uppercase">
                    Gujarat Forest Supply Chain
                </div>
            </div>
        </div>
    );
}