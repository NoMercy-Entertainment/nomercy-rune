// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, expectTypeOf, it } from 'vitest';
import type { PageSlot, UiAction } from '../src/index.ts';
import type { ComponentProps, NMCardProps, SetComponent } from './generated/reference-set.ts';

const label = (component: SetComponent): string | undefined => {
  if (component.component === 'NMCard')
    return component.props.title;

  if (component.component === 'NMNavItem')
    return component.props.icon;

  return undefined;
};

describe('the generated types of the reference set', () => {
  it('narrow a SetComponent on "component" to its own props, with no cast', () => {
    const card: SetComponent = {
      component: 'NMCard',
      props: {
        link: '/tv/1',
        mediaId: '1',
        mediaType: 'tv',
        shows: 'tv/1',
        title: 'A title',
      },
    };

    expect(label(card)).toBe('A title');

    if (card.component === 'NMCard') {
      expectTypeOf(card.props).toEqualTypeOf<NMCardProps>();
      expectTypeOf(card.props.title).toEqualTypeOf<string>();
      expectTypeOf(card.props.year).toEqualTypeOf<number | undefined>();
    }
  });

  it('maps every wire name to its props type', () => {
    expectTypeOf<ComponentProps['NMCard']>().toEqualTypeOf<NMCardProps>();
    expectTypeOf<NMCardProps['actions']>().toEqualTypeOf<readonly UiAction[] | undefined>();
    expectTypeOf<NMCardProps['on']>().not.toBeNever();
  });

  it('derives the shared wire types from their field lists', () => {
    expectTypeOf<PageSlot['link']>().toEqualTypeOf<string>();
    expectTypeOf<PageSlot['plugin']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PageSlot['key']>().toEqualTypeOf<readonly string[]>();
  });
});
