// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Api.Navigation;

// THE PARTS OF THE NAVIGATION. One list, so a group name is never typed in a page.
// A page names its group:      [InNavigation(NavGroups.Browse, Icons.WitchHat, Order = 30)]
// The setup asks for a group:  navigation.Group(NavGroups.Browse)

public static class NavGroups
{
    public const string Browse = "browse";
    public const string Music = "music";
}
