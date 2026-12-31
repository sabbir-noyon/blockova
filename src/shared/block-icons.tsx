import type { ReactNode } from 'react';

function blockIcon( children: ReactNode ) {
	return (
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
			<g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter">
				{ children }
			</g>
		</svg>
	);
}

export const queryGridIcon = blockIcon(
	<>
		<path d="M3.5 4h7v6.5h-7zM14 4h6.5v6.5H14zM3.5 14h7v6.5h-7zM14 14h6.5v6.5H14z" />
		<path d="M5.7 7.2h2.5" />
	</>
);

export const resourceLibraryIcon = blockIcon(
	<>
		<path d="M13 4H4v16h9M7.5 7.5h5M7.5 11.5H10M7.5 15.5h4" />
		<circle cx="16" cy="12.5" r="3.5" />
		<path d="m18.6 15 2.9 3.3" />
	</>
);

export const accordionIcon = blockIcon(
	<path d="M4 4h16v10H4zM4 17.5h16v3H4zM7 8h5m3.5.5 1.5 1.5 1.5-1.5M7 11.5h4" />
);

export const accordionItemIcon = blockIcon(
	<path d="M4 6h16v12H4zM4 11h16M7 8.5h4m4.5-.7L17 9.3l1.5-1.5M7 14.8h7" />
);

export const tabsIcon = blockIcon(
	<path d="M4 8V4h7v4h9v12H4zM13 5.5h5M5 8h5m-3 4.5h8m-8 3.5h5" />
);

export const tabItemIcon = blockIcon(
	<path d="M5 8V4.5h9V8h5v11H5zM5 8h9M8 12h7m-7 3.5h5" />
);

export const contentCollectionIcon = blockIcon(
	<path d="M7.5 3.5h13V17M4 7h13v13H4zM7 11h7m-7 4h4" />
);
