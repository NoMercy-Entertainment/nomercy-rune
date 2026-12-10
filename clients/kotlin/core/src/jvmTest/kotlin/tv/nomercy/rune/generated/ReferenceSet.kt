// Made by tools/generate-kotlin.mjs from rune-contract.json. Do not edit.
package tv.nomercy.rune.generated

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.Accessibility
import tv.nomercy.rune.ActionData
import tv.nomercy.rune.ComponentData
import tv.nomercy.rune.FieldRule
import tv.nomercy.rune.FocusRule
import tv.nomercy.rune.Text
import tv.nomercy.rune.UiAction
import tv.nomercy.rune.asBoolean
import tv.nomercy.rune.asDouble
import tv.nomercy.rune.asList
import tv.nomercy.rune.asLong
import tv.nomercy.rune.asMap
import tv.nomercy.rune.asString

public data class ColorPalette(
    val backdrop: ImageColors? = null,
    val logo: ImageColors? = null,
    val poster: ImageColors? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ColorPalette? {
            val obj = json as? JsonObject ?: return null

            return ColorPalette(
                backdrop = ImageColors.fromJson(obj["backdrop"]),
                logo = ImageColors.fromJson(obj["logo"]),
                poster = ImageColors.fromJson(obj["poster"]),
            )
        }
    }
}

public data class ContentRating(
    val country: String,
    val image: String? = null,
    val rating: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ContentRating? {
            val obj = json as? JsonObject ?: return null

            return ContentRating(
                country = obj["country"].asString() ?: return null,
                image = obj["image"].asString(),
                rating = obj["rating"].asString() ?: return null,
            )
        }
    }
}

public data class ImageColors(
    val darkMuted: String,
    val darkVibrant: String,
    val lightMuted: String,
    val lightVibrant: String,
    val primary: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ImageColors? {
            val obj = json as? JsonObject ?: return null

            return ImageColors(
                darkMuted = obj["darkMuted"].asString() ?: return null,
                darkVibrant = obj["darkVibrant"].asString() ?: return null,
                lightMuted = obj["lightMuted"].asString() ?: return null,
                lightVibrant = obj["lightVibrant"].asString() ?: return null,
                primary = obj["primary"].asString() ?: return null,
            )
        }
    }
}

public data class NamedLink(
    val link: String,
    val name: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NamedLink? {
            val obj = json as? JsonObject ?: return null

            return NamedLink(
                link = obj["link"].asString() ?: return null,
                name = obj["name"].asString() ?: return null,
            )
        }
    }
}

public data class NMCardProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val backdrop: String? = null,
    val colorPalette: ColorPalette? = null,
    val createdAt: String? = null,
    val duration: Long? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val haveItems: Long? = null,
    val id: String? = null,
    val isFavorite: Boolean? = null,
    val link: String,
    val logo: String? = null,
    val mediaId: String,
    val mediaType: String,
    val menu: List<UiAction>? = null,
    val numberOfItems: Long? = null,
    val on: Map<String, ActionData>? = null,
    val overview: String? = null,
    val percentage: Double? = null,
    val poster: String? = null,
    val rating: ContentRating? = null,
    val shows: String,
    val subtitle: Text? = null,
    val title: String,
    val titleSort: String? = null,
    val year: Long? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMCardProps? {
            val obj = json as? JsonObject ?: return null

            return NMCardProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                backdrop = obj["backdrop"].asString(),
                colorPalette = ColorPalette.fromJson(obj["colorPalette"]),
                createdAt = obj["createdAt"].asString(),
                duration = obj["duration"].asLong(),
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                haveItems = obj["haveItems"].asLong(),
                id = obj["id"].asString(),
                isFavorite = obj["isFavorite"].asBoolean(),
                link = obj["link"].asString() ?: return null,
                logo = obj["logo"].asString(),
                mediaId = obj["mediaId"].asString() ?: return null,
                mediaType = obj["mediaType"].asString() ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                numberOfItems = obj["numberOfItems"].asLong(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                overview = obj["overview"].asString(),
                percentage = obj["percentage"].asDouble(),
                poster = obj["poster"].asString(),
                rating = ContentRating.fromJson(obj["rating"]),
                shows = obj["shows"].asString() ?: return null,
                subtitle = Text.fromJson(obj["subtitle"]),
                title = obj["title"].asString() ?: return null,
                titleSort = obj["titleSort"].asString(),
                year = obj["year"].asLong(),
            )
        }
    }
}

public data class NMCarouselProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val items: List<ComponentData>,
    val menu: List<UiAction>? = null,
    val moreLink: String? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMCarouselProps? {
            val obj = json as? JsonObject ?: return null

            return NMCarouselProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                items = obj["items"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                moreLink = obj["moreLink"].asString(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class NMEmptyStateProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val description: Text? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val icon: String? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMEmptyStateProps? {
            val obj = json as? JsonObject ?: return null

            return NMEmptyStateProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                description = Text.fromJson(obj["description"]),
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                icon = obj["icon"].asString(),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class NMFormProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val fields: List<ComponentData>,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val submit: UiAction? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMFormProps? {
            val obj = json as? JsonObject ?: return null

            return NMFormProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                fields = obj["fields"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                submit = UiAction.fromJson(obj["submit"]),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class NMGridProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val items: List<ComponentData>,
    val menu: List<UiAction>? = null,
    val next: String? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMGridProps? {
            val obj = json as? JsonObject ?: return null

            return NMGridProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                items = obj["items"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                next = obj["next"].asString(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class NMHomeCardProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val backdrop: String? = null,
    val colorPalette: ColorPalette? = null,
    val duration: Long? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val link: String,
    val logo: String? = null,
    val mediaId: String,
    val mediaType: String,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val overview: String? = null,
    val poster: String? = null,
    val posterIsTextless: Boolean? = null,
    val rating: ContentRating? = null,
    val shows: String,
    val title: String,
    val videoId: String? = null,
    val year: Long? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMHomeCardProps? {
            val obj = json as? JsonObject ?: return null

            return NMHomeCardProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                backdrop = obj["backdrop"].asString(),
                colorPalette = ColorPalette.fromJson(obj["colorPalette"]),
                duration = obj["duration"].asLong(),
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                link = obj["link"].asString() ?: return null,
                logo = obj["logo"].asString(),
                mediaId = obj["mediaId"].asString() ?: return null,
                mediaType = obj["mediaType"].asString() ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                overview = obj["overview"].asString(),
                poster = obj["poster"].asString(),
                posterIsTextless = obj["posterIsTextless"].asBoolean(),
                rating = ContentRating.fromJson(obj["rating"]),
                shows = obj["shows"].asString() ?: return null,
                title = obj["title"].asString() ?: return null,
                videoId = obj["videoId"].asString(),
                year = obj["year"].asLong(),
            )
        }
    }
}

public data class NMListProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val items: List<ComponentData>,
    val menu: List<UiAction>? = null,
    val next: String? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMListProps? {
            val obj = json as? JsonObject ?: return null

            return NMListProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                items = obj["items"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                next = obj["next"].asString(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class NMNavItemProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val badge: Long? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val icon: String,
    val id: String? = null,
    val link: String,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMNavItemProps? {
            val obj = json as? JsonObject ?: return null

            return NMNavItemProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                badge = obj["badge"].asLong(),
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                icon = obj["icon"].asString() ?: return null,
                id = obj["id"].asString(),
                link = obj["link"].asString() ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public data class NMTextFieldProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val isRequired: Boolean? = null,
    val label: Text? = null,
    val maxLength: Long? = null,
    val menu: List<UiAction>? = null,
    val name: String,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val value: String? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMTextFieldProps? {
            val obj = json as? JsonObject ?: return null

            return NMTextFieldProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                isRequired = obj["isRequired"].asBoolean(),
                label = Text.fromJson(obj["label"]),
                maxLength = obj["maxLength"].asLong(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                name = obj["name"].asString() ?: return null,
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                value = obj["value"].asString(),
            )
        }
    }
}

public data class NMTrackRowProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val album: NamedLink? = null,
    val artists: List<NamedLink>? = null,
    val cover: String? = null,
    val duration: Long? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val isFavorite: Boolean? = null,
    val link: String,
    val menu: List<UiAction>? = null,
    val number: Long? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String,
    val title: String,
    val trackId: String,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): NMTrackRowProps? {
            val obj = json as? JsonObject ?: return null

            return NMTrackRowProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                album = NamedLink.fromJson(obj["album"]),
                artists = obj["artists"].asList { v1 -> NamedLink.fromJson(v1) },
                cover = obj["cover"].asString(),
                duration = obj["duration"].asLong(),
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                isFavorite = obj["isFavorite"].asBoolean(),
                link = obj["link"].asString() ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                number = obj["number"].asLong(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString() ?: return null,
                title = obj["title"].asString() ?: return null,
                trackId = obj["trackId"].asString() ?: return null,
            )
        }
    }
}

public data class ProductTileProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val price: String? = null,
    val shows: String? = null,
    val title: Text,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ProductTileProps? {
            val obj = json as? JsonObject ?: return null

            return ProductTileProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                price = obj["price"].asString(),
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public data class ShopFormProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val fields: List<ComponentData>,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ShopFormProps? {
            val obj = json as? JsonObject ?: return null

            return ShopFormProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                fields = obj["fields"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class ShopInputProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ShopInputProps? {
            val obj = json as? JsonObject ?: return null

            return ShopInputProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public data class ShopRowProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val items: List<ComponentData>,
    val menu: List<UiAction>? = null,
    val next: String? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): ShopRowProps? {
            val obj = json as? JsonObject ?: return null

            return ShopRowProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                items = obj["items"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                next = obj["next"].asString(),
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class TestGroupProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val items: List<ComponentData>,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text? = null,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): TestGroupProps? {
            val obj = json as? JsonObject ?: return null

            return TestGroupProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                items = obj["items"].asList { v1 -> ComponentData.fromJson(v1) } ?: return null,
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]),
            )
        }
    }
}

public data class TestInputProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): TestInputProps? {
            val obj = json as? JsonObject ?: return null

            return TestInputProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public data class TestTileProps(
    val a11y: Accessibility? = null,
    val actions: List<UiAction>? = null,
    val field: FieldRule? = null,
    val focus: FocusRule? = null,
    val id: String? = null,
    val menu: List<UiAction>? = null,
    val on: Map<String, ActionData>? = null,
    val shows: String? = null,
    val title: Text,
) {
    public companion object {
        public fun fromJson(json: JsonElement?): TestTileProps? {
            val obj = json as? JsonObject ?: return null

            return TestTileProps(
                a11y = Accessibility.fromJson(obj["a11y"]),
                actions = obj["actions"].asList { v1 -> UiAction.fromJson(v1) },
                field = FieldRule.fromJson(obj["field"]),
                focus = FocusRule.fromJson(obj["focus"]),
                id = obj["id"].asString(),
                menu = obj["menu"].asList { v1 -> UiAction.fromJson(v1) },
                on = obj["on"].asMap { v1 -> ActionData.fromJson(v1) },
                shows = obj["shows"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public sealed interface SetComponent {
    public val component: String
}

public data class NMCard(val props: NMCardProps) : SetComponent {
    override val component: String get() = "NMCard"
}

public data class NMCarousel(val props: NMCarouselProps) : SetComponent {
    override val component: String get() = "NMCarousel"
}

public data class NMEmptyState(val props: NMEmptyStateProps) : SetComponent {
    override val component: String get() = "NMEmptyState"
}

public data class NMForm(val props: NMFormProps) : SetComponent {
    override val component: String get() = "NMForm"
}

public data class NMGrid(val props: NMGridProps) : SetComponent {
    override val component: String get() = "NMGrid"
}

public data class NMHomeCard(val props: NMHomeCardProps) : SetComponent {
    override val component: String get() = "NMHomeCard"
}

public data class NMList(val props: NMListProps) : SetComponent {
    override val component: String get() = "NMList"
}

public data class NMNavItem(val props: NMNavItemProps) : SetComponent {
    override val component: String get() = "NMNavItem"
}

public data class NMTextField(val props: NMTextFieldProps) : SetComponent {
    override val component: String get() = "NMTextField"
}

public data class NMTrackRow(val props: NMTrackRowProps) : SetComponent {
    override val component: String get() = "NMTrackRow"
}

public data class ProductTile(val props: ProductTileProps) : SetComponent {
    override val component: String get() = "ProductTile"
}

public data class ShopForm(val props: ShopFormProps) : SetComponent {
    override val component: String get() = "ShopForm"
}

public data class ShopInput(val props: ShopInputProps) : SetComponent {
    override val component: String get() = "ShopInput"
}

public data class ShopRow(val props: ShopRowProps) : SetComponent {
    override val component: String get() = "ShopRow"
}

public data class TestGroup(val props: TestGroupProps) : SetComponent {
    override val component: String get() = "TestGroup"
}

public data class TestInput(val props: TestInputProps) : SetComponent {
    override val component: String get() = "TestInput"
}

public data class TestTile(val props: TestTileProps) : SetComponent {
    override val component: String get() = "TestTile"
}

// The typed component for a component of the wire. Null: the set has no component of this name.
public fun setComponentOf(data: ComponentData): SetComponent? = when (data.component) {
    "NMCard" -> NMCardProps.fromJson(data.props)?.let(::NMCard)
    "NMCarousel" -> NMCarouselProps.fromJson(data.props)?.let(::NMCarousel)
    "NMEmptyState" -> NMEmptyStateProps.fromJson(data.props)?.let(::NMEmptyState)
    "NMForm" -> NMFormProps.fromJson(data.props)?.let(::NMForm)
    "NMGrid" -> NMGridProps.fromJson(data.props)?.let(::NMGrid)
    "NMHomeCard" -> NMHomeCardProps.fromJson(data.props)?.let(::NMHomeCard)
    "NMList" -> NMListProps.fromJson(data.props)?.let(::NMList)
    "NMNavItem" -> NMNavItemProps.fromJson(data.props)?.let(::NMNavItem)
    "NMTextField" -> NMTextFieldProps.fromJson(data.props)?.let(::NMTextField)
    "NMTrackRow" -> NMTrackRowProps.fromJson(data.props)?.let(::NMTrackRow)
    "ProductTile" -> ProductTileProps.fromJson(data.props)?.let(::ProductTile)
    "ShopForm" -> ShopFormProps.fromJson(data.props)?.let(::ShopForm)
    "ShopInput" -> ShopInputProps.fromJson(data.props)?.let(::ShopInput)
    "ShopRow" -> ShopRowProps.fromJson(data.props)?.let(::ShopRow)
    "TestGroup" -> TestGroupProps.fromJson(data.props)?.let(::TestGroup)
    "TestInput" -> TestInputProps.fromJson(data.props)?.let(::TestInput)
    "TestTile" -> TestTileProps.fromJson(data.props)?.let(::TestTile)
    else -> null
}
