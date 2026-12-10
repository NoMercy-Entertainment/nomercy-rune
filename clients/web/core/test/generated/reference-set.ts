// Made by tools/generate-types.mjs from rune-contract.json. Do not edit.
import type { BaseProps, Text, UiAction } from '@nomercy-entertainment/rune';

export interface ColorPalette {
    readonly backdrop?: ImageColors;
    readonly logo?: ImageColors;
    readonly poster?: ImageColors;
}

export interface ContentRating {
    readonly country: string;
    readonly image?: string;
    readonly rating: string;
}

export interface ImageColors {
    readonly darkMuted: string;
    readonly darkVibrant: string;
    readonly lightMuted: string;
    readonly lightVibrant: string;
    readonly primary: string;
}

export interface NamedLink {
    readonly link: string;
    readonly name: string;
}

export interface NMCardProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly backdrop?: string;
    readonly colorPalette?: ColorPalette;
    readonly createdAt?: string;
    readonly duration?: number;
    readonly haveItems?: number;
    readonly id?: string;
    readonly isFavorite?: boolean;
    readonly link: string;
    readonly logo?: string;
    readonly mediaId: string;
    readonly mediaType: string;
    readonly menu?: readonly UiAction[];
    readonly numberOfItems?: number;
    readonly overview?: string;
    readonly percentage?: number;
    readonly poster?: string;
    readonly rating?: ContentRating;
    readonly shows: string;
    readonly subtitle?: Text;
    readonly title: string;
    readonly titleSort?: string;
    readonly year?: number;
}

export interface NMCarouselProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly SetComponent[];
    readonly menu?: readonly UiAction[];
    readonly moreLink?: string;
    readonly shows?: string;
    readonly title?: Text;
}

export interface NMEmptyStateProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly description?: Text;
    readonly icon?: string;
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title?: Text;
}

export interface NMFormProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly fields: readonly SetComponent[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly submit?: UiAction;
    readonly title?: Text;
}

export interface NMGridProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly SetComponent[];
    readonly menu?: readonly UiAction[];
    readonly next?: string;
    readonly shows?: string;
    readonly title?: Text;
}

export interface NMHomeCardProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly backdrop?: string;
    readonly colorPalette?: ColorPalette;
    readonly duration?: number;
    readonly id?: string;
    readonly link: string;
    readonly logo?: string;
    readonly mediaId: string;
    readonly mediaType: string;
    readonly menu?: readonly UiAction[];
    readonly overview?: string;
    readonly poster?: string;
    readonly posterIsTextless?: boolean;
    readonly rating?: ContentRating;
    readonly shows: string;
    readonly title: string;
    readonly videoId?: string;
    readonly year?: number;
}

export interface NMListProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly SetComponent[];
    readonly menu?: readonly UiAction[];
    readonly next?: string;
    readonly shows?: string;
    readonly title?: Text;
}

export interface NMNavItemProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly badge?: number;
    readonly icon: string;
    readonly id?: string;
    readonly link: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title: Text;
}

export interface NMTextFieldProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly isRequired?: boolean;
    readonly label?: Text;
    readonly maxLength?: number;
    readonly menu?: readonly UiAction[];
    readonly name: string;
    readonly shows?: string;
    readonly value?: string;
}

export interface NMTrackRowProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly album?: NamedLink;
    readonly artists?: readonly NamedLink[];
    readonly cover?: string;
    readonly duration?: number;
    readonly id?: string;
    readonly isFavorite?: boolean;
    readonly link: string;
    readonly menu?: readonly UiAction[];
    readonly number?: number;
    readonly shows: string;
    readonly title: string;
    readonly trackId: string;
}

export interface ProductTileProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly price?: string;
    readonly shows?: string;
    readonly title: Text;
}

export interface ShopFormProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly fields: readonly ({ readonly component: "ShopInput"; readonly props: ShopInputProps })[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title?: Text;
}

export interface ShopInputProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title: Text;
}

export interface ShopRowProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly ({ readonly component: "ProductTile"; readonly props: ProductTileProps })[];
    readonly menu?: readonly UiAction[];
    readonly next?: string;
    readonly shows?: string;
    readonly title?: Text;
}

export interface TestGroupProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly ({ readonly component: "TestInput"; readonly props: TestInputProps } | { readonly component: "TestTile"; readonly props: TestTileProps })[];
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title?: Text;
}

export interface TestInputProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title: Text;
}

export interface TestTileProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly title: Text;
}

export interface ComponentProps {
    readonly NMCard: NMCardProps;
    readonly NMCarousel: NMCarouselProps;
    readonly NMEmptyState: NMEmptyStateProps;
    readonly NMForm: NMFormProps;
    readonly NMGrid: NMGridProps;
    readonly NMHomeCard: NMHomeCardProps;
    readonly NMList: NMListProps;
    readonly NMNavItem: NMNavItemProps;
    readonly NMTextField: NMTextFieldProps;
    readonly NMTrackRow: NMTrackRowProps;
    readonly ProductTile: ProductTileProps;
    readonly ShopForm: ShopFormProps;
    readonly ShopInput: ShopInputProps;
    readonly ShopRow: ShopRowProps;
    readonly TestGroup: TestGroupProps;
    readonly TestInput: TestInputProps;
    readonly TestTile: TestTileProps;
}

export type SetComponent =
    | { readonly component: "NMCard"; readonly props: NMCardProps }
    | { readonly component: "NMCarousel"; readonly props: NMCarouselProps }
    | { readonly component: "NMEmptyState"; readonly props: NMEmptyStateProps }
    | { readonly component: "NMForm"; readonly props: NMFormProps }
    | { readonly component: "NMGrid"; readonly props: NMGridProps }
    | { readonly component: "NMHomeCard"; readonly props: NMHomeCardProps }
    | { readonly component: "NMList"; readonly props: NMListProps }
    | { readonly component: "NMNavItem"; readonly props: NMNavItemProps }
    | { readonly component: "NMTextField"; readonly props: NMTextFieldProps }
    | { readonly component: "NMTrackRow"; readonly props: NMTrackRowProps }
    | { readonly component: "ProductTile"; readonly props: ProductTileProps }
    | { readonly component: "ShopForm"; readonly props: ShopFormProps }
    | { readonly component: "ShopInput"; readonly props: ShopInputProps }
    | { readonly component: "ShopRow"; readonly props: ShopRowProps }
    | { readonly component: "TestGroup"; readonly props: TestGroupProps }
    | { readonly component: "TestInput"; readonly props: TestInputProps }
    | { readonly component: "TestTile"; readonly props: TestTileProps }
