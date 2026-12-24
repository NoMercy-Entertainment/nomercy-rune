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
import tv.nomercy.rune.asList
import tv.nomercy.rune.asMap
import tv.nomercy.rune.asString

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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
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
    val target: String? = null,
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
                target = obj["target"].asString(),
                title = Text.fromJson(obj["title"]) ?: return null,
            )
        }
    }
}

public sealed interface SetComponent {
    public val component: String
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
    "ProductTile" -> ProductTileProps.fromJson(data.props)?.let(::ProductTile)
    "ShopForm" -> ShopFormProps.fromJson(data.props)?.let(::ShopForm)
    "ShopInput" -> ShopInputProps.fromJson(data.props)?.let(::ShopInput)
    "ShopRow" -> ShopRowProps.fromJson(data.props)?.let(::ShopRow)
    "TestGroup" -> TestGroupProps.fromJson(data.props)?.let(::TestGroup)
    "TestInput" -> TestInputProps.fromJson(data.props)?.let(::TestInput)
    "TestTile" -> TestTileProps.fromJson(data.props)?.let(::TestTile)
    else -> null
}
