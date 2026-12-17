<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from "vue";
import { useAuthStore } from "@/stores/auth";
import { createGameRequest, fetchGamesRequest, updateGameRequest } from "@/services/gameService";
import getGameErrorMessage from "@/constants/gamesErrors";

const authStore = useAuthStore();

const modalRef = ref(null);
const editingGameId = ref(null);
const isModalOpen = ref(false);
const isSubmitting = ref(false);
let previousBodyOverflow = "";

const form = reactive({
    title: "",
    developer: "",
    genre: "",
    platforms: [],
    price: null,
    rating: null,
    stock: null,
});

const resetForm = () => {
    form.title = "";
    form.developer = "";
    form.genre = "";
    form.platforms = [];
    form.price = null;
    form.rating = null;
    form.stock = null;
};

const openEditModal = (game) => {
    editingGameId.value = game.id;
    form.title = game.title;
    form.developer = game.developer;
    form.genre = game.genre;
    form.price = game.price;
    form.platforms = [...game.platforms];
    form.rating = game.rating;
    form.stock = game.stock;
    isModalOpen.value = true;
};

const openModal = () => {
    editingGameId.value = null;
    resetForm();
    isModalOpen.value = true;
};

const closeModal = () => {
    resetForm();
    isModalOpen.value = false;
    editingGameId.value = null;
};

const handleTabTrap = (e) => {
    if (!modalRef.value) return;

    const focusableElements = modalRef.value.querySelectorAll(
        "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
    );

    if (focusableElements.length === 0) return;

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (e.shiftKey) {
        if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
        }
    } else {
        if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
        }
    }
};

watch(isModalOpen, async (isOpen) => {
    if (isOpen) {
        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        await nextTick();
        if (!isModalOpen.value || !modalRef.value) return;

        const firstInput = modalRef.value.querySelector("input:not([type='checkbox']):not([disabled])");
        if (firstInput) firstInput.focus();
    } else {
        document.body.style.overflow = previousBodyOverflow;
    }
});

const games = ref([]);
const fetchError = ref(null);
const isLoading = ref(true);

const searchTerm = ref("");
const openDropdown = ref(null);
const selectedPlatform = ref([]);
const selectedRating = ref("all");
const selectedStatus = ref("all");

const sortBy = ref("id");
const sortDirection = ref("asc");

const currentPage = ref(1);
const perPage = ref(5);
const perPageOptions = [5, 10, 15, 20];

const totalItems = computed(() => sortedGames.value.length);
const totalPages = computed(() => Math.ceil(totalItems.value / perPage.value));
const rangeStart = computed(() => {
    if (totalItems.value === 0) return 0;
    return (currentPage.value - 1) * perPage.value + 1;
});
const rangeEnd = computed(() => Math.min(currentPage.value * perPage.value, totalItems.value));

const setPerPage = (value) => {
    perPage.value = value;
    currentPage.value = 1;
};

const getSortIconClass = (column) => {
    if (sortBy.value !== column) {
        return ["fa-solid", "fa-arrows-up-down"];
    }

    return sortDirection.value === "asc" ? ["fa-solid", "fa-arrow-down-short-wide"] : ["fa-solid", "fa-arrow-up-short-wide"];
};

const handleSort = (column) => {
    if (sortBy.value === column) {
        sortDirection.value = sortDirection.value === "asc" ? "desc" : "asc";
    } else {
        sortBy.value = column;
        sortDirection.value = "asc";
    }
};

const clearSearch = () => {
    searchTerm.value = "";
};

const clearFilters = () => {
    selectedPlatform.value = [];
    selectedRating.value = "all";
    selectedStatus.value = "all";
};

const resetFilters = () => {
    clearSearch();
    clearFilters();
};

watch(searchTerm, () => {
    localStorage.setItem("savedSearchTerm", searchTerm.value);
    currentPage.value = 1;
});

watch(
    selectedPlatform,
    () => {
        localStorage.setItem("savedSelectedPlatform", JSON.stringify(selectedPlatform.value));
        currentPage.value = 1;
    },
    { deep: true }
);

watch(
    selectedRating,
    () => {
        localStorage.setItem("savedSelectedRating", selectedRating.value);
        currentPage.value = 1;
    },
    { deep: true }
);

watch(
    selectedStatus,
    () => {
        localStorage.setItem("savedSelectedStatus", selectedStatus.value);
        currentPage.value = 1;
    },
    { deep: true }
);

watch(
    sortBy,
    () => {
        localStorage.setItem("savedSortBy", sortBy.value);
        currentPage.value = 1;
    },
    { deep: true }
);

watch(
    sortDirection,
    () => {
        localStorage.setItem("savedSortDirection", sortDirection.value);
        currentPage.value = 1;
    },
    { deep: true }
);

watch(perPage, () => {
    localStorage.setItem("savedPerPage", perPage.value);
    currentPage.value = 1;
});

watch(currentPage, () => {
    localStorage.setItem("savedCurrentPage", currentPage.value);
});

const toggleDropdown = (name) => {
    if (openDropdown.value === name) {
        openDropdown.value = null;
    } else {
        openDropdown.value = name;
    }
};

const selectOption = (filterType, value) => {
    if (filterType === "platform") {
        if (value === "all") {
            selectedPlatform.value = [];
        } else {
            const idx = selectedPlatform.value.indexOf(value);
            if (idx > -1) {
                selectedPlatform.value.splice(idx, 1);
            } else {
                selectedPlatform.value.push(value);
            }
        }
    }
    if (filterType === "rating") selectedRating.value = value;
    if (filterType === "status") selectedStatus.value = value;
    openDropdown.value = null;
};

const searchOnlyResults = computed(() => {
    const term = searchTerm.value.trim().toLowerCase();
    if (!term) return games.value;
    return games.value.filter((game) => game.title.toLowerCase().includes(term));
});

const filteredGames = computed(() => {
    return games.value
        .filter((game) => game.title.toLowerCase().includes(searchTerm.value.trim().toLowerCase()))
        .filter((game) => {
            if (selectedPlatform.value.length === 0) return true;
            return game.platforms.some((p) => selectedPlatform.value.includes(p));
        })
        .filter((game) => {
            if (selectedRating.value === "all") return true;
            if (selectedRating.value === "unrated") return game.rating === null;
            if (game.rating === null) return false;
            if (selectedRating.value === "high") return game.rating >= 8.0;
            if (selectedRating.value === "medium") return game.rating >= 6.0 && game.rating < 8.0;
            if (selectedRating.value === "low") return game.rating < 6.0;
            return true;
        })
        .filter((game) => {
            if (selectedStatus.value === "all") return true;
            if (selectedStatus.value === "in-stock") return game.stock > 0;
            if (selectedStatus.value === "low-stock") return game.stock > 0 && game.stock < 50;
            if (selectedStatus.value === "out-of-stock") return game.stock === 0;
            return true;
        });
});

const sortedGames = computed(() => {
    const sorted = [...filteredGames.value];
    if (sortBy.value) {
        sorted.sort((a, b) => {
            let valA = a[sortBy.value];
            let valB = b[sortBy.value];

            if (sortBy.value === "rating") {
                valA = valA ?? -1;
                valB = valB ?? -1;
            }

            if (typeof valA === "string") {
                valA = valA.toLowerCase();
                valB = valB.toLowerCase();
            }
            if (valA < valB) return sortDirection.value === "asc" ? -1 : 1;
            if (valA > valB) return sortDirection.value === "asc" ? 1 : -1;
            return 0;
        });
    }
    return sorted;
});

const paginatedGames = computed(() => {
    const start = (currentPage.value - 1) * perPage.value;
    const end = start + perPage.value;
    return sortedGames.value.slice(start, end);
});

const stateContent = computed(() => {
    if (fetchError.value) {
        return {
            icon: fetchError.value.icon,
            heading: fetchError.value.heading,
            subtext: fetchError.value.subtext,
            buttonText: "Try Again",
            action: "retry",
        };
    }

    const search = searchTerm.value?.trim();
    const hasSearch = !!search;
    const hasFilters = selectedPlatform.value.length > 0 || selectedRating.value !== "all" || selectedStatus.value !== "all";

    if (hasSearch && searchOnlyResults.value.length === 0) {
        if (hasFilters) {
            return {
                icon: "fa-solid fa-magnifying-glass",
                heading: `No games match "${search}"`,
                subtext: "Try checking your spelling, or reset everything to see all games.",
                buttonText: "Reset All Filters",
                action: "all",
            };
        }
        return {
            icon: "fa-solid fa-magnifying-glass",
            heading: `No games match "${search}"`,
            subtext: "Try checking your spelling or using a different search term.",
            buttonText: "Clear Search",
            action: "search",
        };
    }

    if (hasSearch && hasFilters) {
        return {
            icon: "fa-solid fa-filter",
            heading: `No games match "${search}" with these filters`,
            subtext: "Try removing a filter or two to widen your results.",
            buttonText: "Clear Filters",
            action: "filters",
        };
    }

    return {
        icon: "fa-solid fa-filter",
        heading: "No games match these filters",
        subtext: "Try removing a filter or two to widen your results.",
        buttonText: "Clear Filters",
        action: "filters",
    };
});

const handleEmptyAction = () => {
    if (stateContent.value.action === "retry") {
        fetchGames();
    } else if (stateContent.value.action === "search") {
        clearSearch();
    } else if (stateContent.value.action === "filters") {
        clearFilters();
    } else {
        resetFilters();
    }
};

watch(totalItems, () => {
    if (currentPage.value > totalPages.value) {
        currentPage.value = Math.max(1, totalPages.value);
    }
});

const getRatingClass = (rating) => {
    if (rating >= 8.0) return "high";
    if (rating >= 6.0) return "medium";
    return "low";
};

const getStockStatus = (stock) => {
    if (stock === 0) return "out-of-stock";
    if (stock < 50) return "low-stock";
    return "in-stock";
};

const statusMap = {
    all: "All Stock",
    "in-stock": "In Stock",
    "out-of-stock": "Out of Stock",
    "low-stock": "Low Stock",
};

const handleClickOutside = (event) => {
    if (!event.target.closest(".custom-dropdown")) {
        openDropdown.value = null;
    }
};

const dropdownConfigs = [
    {
        id: "platform",
        multi: true,
        label: "All Platforms",
        selected: () => selectedPlatform.value,
        selectHandler: (value) => selectOption("platform", value),
        toggleHandler: () => toggleDropdown("platform"),
        options: [
            { value: "all", label: "All Platforms", type: "plain" },
            { value: "pc", label: "PC", type: "chip", chipClass: "pc" },
            { value: "ps5", label: "PS5", type: "chip", chipClass: "ps5" },
            { value: "ps4", label: "PS4", type: "chip", chipClass: "ps4" },
            { value: "xsx", label: "XSX", type: "chip", chipClass: "xsx" },
            { value: "nsw", label: "NSW", type: "chip", chipClass: "nsw" },
        ],
        getDisplayText: (selected) => selected.toUpperCase(),
        getDisplayClass: (selected) => {
            return { platform: true, [selected]: true };
        },
    },
    {
        id: "rating",
        multi: false,
        label: "All Ratings",
        selected: () => selectedRating.value,
        selectHandler: (value) => selectOption("rating", value),
        toggleHandler: () => toggleDropdown("rating"),
        options: [
            { value: "all", label: "All Ratings", type: "plain" },
            { value: "high", label: "High (≥ 8.0)", type: "plain" },
            { value: "medium", label: "Medium (6.0–7.9)", type: "plain" },
            { value: "low", label: "Low (≤ 6.0)", type: "plain" },
            { value: "unrated", label: "Unrated ( — )", type: "plain" },
        ],
        getDisplayText: (selected) => {
            const map = {
                all: "All Ratings",
                high: "High (≥ 8.0)",
                medium: "Medium (6.0–7.9)",
                low: "Low (≤ 6.0)",
                unrated: "Unrated ( — )",
            };
            return map[selected] || "All Ratings";
        },
        getDisplayClass: (selected) => {
            const map = {
                all: "all",
                high: "high",
                medium: "medium",
                low: "low",
            };
            return map[selected] || "";
        },
    },
    {
        id: "status",
        multi: false,
        label: "All Stock",
        selected: () => selectedStatus.value,
        selectHandler: (value) => selectOption("status", value),
        toggleHandler: () => toggleDropdown("status"),
        options: [
            { value: "all", label: "All Stock", type: "plain" },
            { value: "in-stock", label: "In Stock", type: "badge", badgeClass: "in-stock" },
            { value: "low-stock", label: "Low Stock", type: "badge", badgeClass: "low-stock" },
            { value: "out-of-stock", label: "Out of Stock", type: "badge", badgeClass: "out-of-stock" },
        ],
        getDisplayText: (selected) => statusMap[selected] || "All Stock",
        getDisplayClass: (selected) => {
            if (selected === "all") return "";
            return { "status-badge": true, [selected]: true };
        },
    },
];

const fetchGames = async () => {
    isLoading.value = true;
    fetchError.value = null;

    try {
        games.value = await fetchGamesRequest(authStore.token);
    } catch (error) {
        fetchError.value = !navigator.onLine ? getGameErrorMessage("offline") : getGameErrorMessage(error.message);
    } finally {
        isLoading.value = false;
    }
};

const submitForm = async () => {
    const isEditing = !!editingGameId.value;
    isSubmitting.value = true;
    try {
        if (isEditing) {
            await updateGameRequest(authStore.token, editingGameId.value, form);
        } else {
            await createGameRequest(authStore.token, form);
        }
        closeModal();
        fetchGames();
    } catch (error) {
        alert(`Error ${isEditing ? "updating" : "creating"} game: ${error.message}`);
    } finally {
        isSubmitting.value = false;
    }
};

const handleOnline = () => {
    if (fetchError.value) fetchGames();
};

onMounted(async () => {
    fetchGames();
    window.addEventListener("online", handleOnline);

    document.addEventListener("click", handleClickOutside);

    const savedSearchTerm = localStorage.getItem("savedSearchTerm");
    if (savedSearchTerm !== null) {
        searchTerm.value = savedSearchTerm;
    }

    const savedSelectedPlatform = localStorage.getItem("savedSelectedPlatform");
    if (savedSelectedPlatform !== null) {
        selectedPlatform.value = JSON.parse(savedSelectedPlatform);
    }

    const savedSelectedRating = localStorage.getItem("savedSelectedRating");
    if (savedSelectedRating !== null) {
        selectedRating.value = savedSelectedRating;
    }

    const savedSelectedStatus = localStorage.getItem("savedSelectedStatus");
    if (savedSelectedStatus !== null) {
        selectedStatus.value = savedSelectedStatus;
    }

    const savedSortBy = localStorage.getItem("savedSortBy");
    if (savedSortBy !== null) {
        sortBy.value = savedSortBy;
    }

    const savedSortDirection = localStorage.getItem("savedSortDirection");
    if (savedSortDirection !== null) {
        sortDirection.value = savedSortDirection;
    }

    const savedPerPage = localStorage.getItem("savedPerPage");
    if (savedPerPage !== null) {
        perPage.value = parseInt(savedPerPage);
    }

    const savedCurrentPage = localStorage.getItem("savedCurrentPage");
    if (savedCurrentPage !== null) {
        currentPage.value = parseInt(savedCurrentPage);
    }
});

onUnmounted(() => {
    document.removeEventListener("click", handleClickOutside);
    window.removeEventListener("online", handleOnline);
    if (isModalOpen.value) {
        document.body.style.overflow = previousBodyOverflow;
    }
});
</script>

<template>
    <div class="table-wrapper">
        <div class="table-controls">
            <div class="search-wrapper">
                <input v-model="searchTerm" type="text" placeholder="Search games..." class="search-input" />
                <button class="reset" @click="resetFilters">Reset All Filters</button>
                <div class="add-game-container">
                    <button class="add-game-btn" @click="openModal">+ Add New Game</button>
                </div>
            </div>
            <div class="filter-wrapper">
                <div v-for="dropdown in dropdownConfigs" :key="dropdown.id" class="custom-dropdown" :class="{ open: openDropdown === dropdown.id }">
                    <button @click="dropdown.toggleHandler()" class="dropdown-trigger">
                        <span v-if="!dropdown.multi" class="dropdown-selected-text" :class="dropdown.getDisplayClass(dropdown.selected())">
                            {{ dropdown.getDisplayText(dropdown.selected()) }}
                        </span>
                        <div v-else class="dropdown-selected-text">
                            <template v-if="dropdown.selected().length === 0">
                                {{ dropdown.label }}
                            </template>
                            <template v-else v-for="(item, index) in dropdown.selected()" :key="item">
                                <span :class="dropdown.getDisplayClass(item)">
                                    {{ dropdown.getDisplayText(item) }}
                                </span>
                                <span v-if="index < dropdown.selected().length - 1" class="or-text">OR</span>
                            </template>
                        </div>
                        <span class="dropdown-arrow"><i class="fa-solid fa-angle-down"></i></span>
                    </button>
                    <div class="dropdown-menu">
                        <template v-if="!dropdown.multi">
                            <button
                                v-for="option in dropdown.options"
                                :key="option.value"
                                @click="dropdown.selectHandler(option.value)"
                                :class="[{ active: dropdown.selected() === option.value }, { 'is-all': option.value === 'all' }]"
                                class="dropdown-option"
                            >
                                <span v-if="option.type === 'chip'" :class="['platform', option.chipClass]">
                                    {{ option.label }}
                                </span>
                                <span v-else-if="option.type === 'badge'" :class="['status-badge', option.badgeClass]">
                                    {{ option.label }}
                                </span>
                                <span v-else :class="option.chipClass ? ['platform', option.chipClass] : ''">
                                    {{ option.label }}
                                </span>
                            </button>
                        </template>
                        <template v-else>
                            <button
                                v-for="option in dropdown.options"
                                :key="option.value"
                                @click="dropdown.selectHandler(option.value)"
                                :class="[
                                    {
                                        active:
                                            option.value === 'all' ? dropdown.selected().length === 0 : dropdown.selected().includes(option.value),
                                    },
                                    { 'is-all': option.value === 'all' },
                                ]"
                                class="dropdown-option"
                            >
                                <span :class="option.chipClass ? ['platform', option.chipClass] : ''">
                                    {{ option.label }}
                                </span>
                            </button>
                        </template>
                    </div>
                </div>
            </div>
        </div>
        <table class="game-table">
            <thead>
                <tr>
                    <th :class="['sortable', { active: sortBy === 'id' }]" @click="handleSort('id')">ID <i :class="getSortIconClass('id')"></i></th>
                    <th :class="['sortable', { active: sortBy === 'title' }]" @click="handleSort('title')">
                        Game Title <i :class="getSortIconClass('title')"></i>
                    </th>
                    <th>Developer/Publisher</th>
                    <th>Genre</th>
                    <th :class="['sortable', { active: sortBy === 'price' }]" @click="handleSort('price')">
                        Price <i :class="getSortIconClass('price')"></i>
                    </th>
                    <th>Platform</th>
                    <th :class="['sortable', { active: sortBy === 'rating' }]" @click="handleSort('rating')">
                        Rating <i :class="getSortIconClass('rating')"></i>
                    </th>
                    <th :class="['sortable', { active: sortBy === 'stock' }]" @click="handleSort('stock')">
                        Stock Status <i :class="getSortIconClass('stock')"></i>
                    </th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <template v-if="isLoading">
                    <tr v-for="n in perPage" :key="`skeleton-${n}`" class="skeleton-row">
                        <td><div class="skeleton skeleton-sm" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td><div class="skeleton skeleton-lg" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td><div class="skeleton skeleton-md" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td><div class="skeleton skeleton-md" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td><div class="skeleton skeleton-sm" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td>
                            <div class="skeleton-flex-platforms">
                                <div class="skeleton skeleton-chip" :style="{ animationDelay: `${n * 80}ms` }"></div>
                                <div class="skeleton skeleton-chip" :style="{ animationDelay: `${n * 80}ms` }"></div>
                            </div>
                        </td>
                        <td>
                            <div class="skeleton-rating">
                                <div class="skeleton skeleton-rating-text" :style="{ animationDelay: `${n * 80}ms` }"></div>
                                <div class="skeleton skeleton-bar" :style="{ animationDelay: `${n * 80}ms` }"></div>
                            </div>
                        </td>
                        <td><div class="skeleton skeleton-badge" :style="{ animationDelay: `${n * 80}ms` }"></div></td>
                        <td>
                            <div class="skeleton-flex">
                                <div class="skeleton skeleton-btn" :style="{ animationDelay: `${n * 80}ms` }"></div>
                                <div class="skeleton skeleton-btn" :style="{ animationDelay: `${n * 80}ms` }"></div>
                            </div>
                        </td>
                    </tr>
                </template>
                <template v-else-if="fetchError || sortedGames.length === 0">
                    <tr class="state-row" :class="{ 'error-state': fetchError }">
                        <td colspan="9">
                            <div class="state-content">
                                <div class="icon-wrapper">
                                    <i :class="stateContent.icon"></i>
                                </div>
                                <h3>{{ stateContent.heading }}</h3>
                                <p>{{ stateContent.subtext }}</p>
                                <button class="empty-btn" @click="handleEmptyAction">
                                    {{ stateContent.buttonText }}
                                </button>
                            </div>
                        </td>
                    </tr>
                </template>
                <template v-else>
                    <tr v-for="game in paginatedGames" :key="game.id">
                        <td>{{ game.id }}</td>
                        <td>{{ game.title }}</td>
                        <td>{{ game.developer }}</td>
                        <td>{{ game.genre }}</td>
                        <td>${{ game.price }}</td>
                        <td>
                            <div class="platforms">
                                <span v-for="platform in game.platforms" :class="platform" class="platform">
                                    {{ platform.toUpperCase() }}
                                </span>
                            </div>
                        </td>
                        <td>
                            <div class="rating-container">
                                <template v-if="game.rating !== null">
                                    <div class="rating">
                                        <span class="rating-value">{{ game.rating.toFixed(1) }}&nbsp; </span>
                                        <span class="rating-max">/ 10</span>
                                    </div>
                                    <div class="progress-bar">
                                        <div
                                            :class="getRatingClass(game.rating)"
                                            :style="{ width: `${(game.rating / 10) * 100}%` }"
                                            class="progress-fill"
                                        ></div>
                                    </div>
                                </template>

                                <template v-else>
                                    <div class="rating">
                                        <span class="rating-unrated">&mdash; &nbsp;</span>
                                        <span class="rating-max">/ 10</span>
                                    </div>
                                    <div class="progress-bar"></div>
                                </template>
                            </div>
                        </td>
                        <td>
                            <span :class="getStockStatus(game.stock)" class="status-badge" :stock="game.stock">
                                {{ statusMap[getStockStatus(game.stock)] }}
                            </span>
                        </td>
                        <td>
                            <div class="actions">
                                <button class="action-btn edit" @click="openEditModal(game)">Edit</button>
                                <button class="action-btn delete">Delete</button>
                            </div>
                        </td>
                    </tr>
                </template>
            </tbody>
        </table>
        <div class="table-footer">
            <div class="pagination-info">
                Showing <span>{{ rangeStart }}</span
                >&dash;<span>{{ rangeEnd }}</span> of <span>{{ totalItems }}</span> games
            </div>
            <div class="pagination-controls">
                <div class="per-page">
                    <span>Show</span>
                    <div
                        class="custom-dropdown"
                        id="pagination-dropdown"
                        @click="toggleDropdown('pagination')"
                        :class="{ open: openDropdown === 'pagination' }"
                    >
                        <button class="dropdown-trigger">
                            <span class="dropdown-selected-text">{{ perPage }}</span>
                            <span class="dropdown-arrow"><i class="fa-solid fa-angle-down"></i></span>
                        </button>
                        <div class="dropdown-menu">
                            <button
                                v-for="option in perPageOptions"
                                :key="option"
                                class="dropdown-option pagination-option"
                                :class="{ active: perPage === option }"
                                @click="setPerPage(option)"
                            >
                                {{ option }}
                            </button>
                        </div>
                    </div>
                    <span>per page</span>
                </div>
                <div class="page-controls">
                    <button class="page-btn" @click="currentPage--" :disabled="currentPage <= 1">
                        <i class="fa-solid fa-caret-left"></i>
                    </button>
                    <button class="page-btn" @click="currentPage++" :disabled="currentPage >= totalPages">
                        <i class="fa-solid fa-caret-right"></i>
                    </button>
                </div>
            </div>
        </div>
    </div>
    <Transition name="fade">
        <div v-if="isModalOpen" class="modal-overlay" @click.self="closeModal" @keydown.tab="handleTabTrap" @keydown.escape="closeModal">
            <div class="modal-content" ref="modalRef">
                <div class="modal-header">
                    <h2>{{ editingGameId ? "Edit game" : "Forge New Game" }}</h2>
                    <button id="close-modal" class="modal-close" @click="closeModal">&times;</button>
                </div>
                <form @submit.prevent="submitForm">
                    <div class="form-group">
                        <label>Game Title <span class="required">*</span></label>
                        <input type="text" v-model="form.title" required />
                    </div>
                    <div class="form-group">
                        <label>Developer/Publisher <span class="required">*</span></label>
                        <input type="text" v-model="form.developer" required placeholder="e.g., Electronic Arts, Activision" />
                    </div>
                    <div class="form-group">
                        <label>Genre <span class="required">*</span></label>
                        <input type="text" v-model="form.genre" required placeholder="e.g., RPG, Action" />
                    </div>
                    <div class="form-group platform-row">
                        <label>Platforms <span class="required">*</span></label>
                        <div class="platform-checkboxes">
                            <label class="platform-label">
                                <input type="checkbox" value="pc" v-model="form.platforms" />
                                <span class="platform pc">PC</span>
                            </label>
                            <label class="platform-label">
                                <input type="checkbox" value="ps5" v-model="form.platforms" />
                                <span class="platform ps5">PS5</span>
                            </label>
                            <label class="platform-label">
                                <input type="checkbox" value="ps4" v-model="form.platforms" />
                                <span class="platform ps4">PS4</span>
                            </label>
                            <label class="platform-label">
                                <input type="checkbox" value="xsx" v-model="form.platforms" />
                                <span class="platform xsx">XSX</span>
                            </label>
                            <label class="platform-label">
                                <input type="checkbox" value="nsw" v-model="form.platforms" />
                                <span class="platform nsw">NSW</span>
                            </label>
                        </div>
                    </div>
                    <div class="form-grid">
                        <div class="form-group">
                            <label>Price ($) <span class="required">*</span></label>
                            <input type="number" v-model.number="form.price" step="0.01" min="0" required placeholder="0.00" />
                        </div>
                        <div class="form-group">
                            <label>Rating (0-10)</label>
                            <input type="number" v-model.number="form.rating" step="0.1" min="0" max="10" placeholder="—" />
                        </div>
                        <div class="form-group">
                            <label>Stock <span class="required">*</span></label>
                            <input type="number" v-model.number="form.stock" min="0" required placeholder="0" />
                        </div>
                    </div>
                    <div class="form-actions">
                        <button type="button" class="cancel-btn" @click="closeModal">Cancel</button>
                        <button
                            type="submit"
                            class="save-btn"
                            :disabled="form.platforms.length === 0 || isSubmitting"
                            :title="form.platforms.length === 0 ? 'Select at least one platform' : ''"
                        >
                            <span v-if="isSubmitting" class="spinner"></span>
                            {{ editingGameId ? "Save Changes" : "Add Game" }}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    </Transition>
</template>

<style scoped lang="scss">
.table-wrapper {
    transition: variables.$transition-smooth;
    position: relative;
    padding: 1rem 1rem;

    .table-controls {
        @include mixins.flex-between;
        margin-bottom: 1.5rem;
        gap: 1rem;

        .search-wrapper {
            @include mixins.flex-center;
            gap: 0.5rem;

            * {
                height: 2.25rem;
            }

            .search-input {
                @include mixins.focus-ring;
                transition: variables.$transition-smooth;
                background: colors.$bg-card;
                border: variables.$border-light;
                color: colors.$text-primary;
                padding: 0 1rem;
                border-radius: variables.$radius;
            }

            .reset {
                @include mixins.focus-ring;
                transition: variables.$transition-smooth;
                background: colors.$bg-card;
                border: variables.$border-light;
                color: colors.$text-primary;
                border-radius: variables.$radius;
                padding: 0.5rem 2rem 0.5rem 1rem;
                width: max-content;
                font-size: 0.875rem;
                font-weight: 500;
                cursor: pointer;
                user-select: none;

                &:hover {
                    border-color: colors.$accent;
                    background: functions.alpha(colors.$accent, 0.05);
                }
            }

            .add-game-container {
                @include mixins.flex-center;

                .add-game-btn {
                    @include mixins.focus-ring;
                    transition: variables.$transition-smooth;
                    background: colors.$accent;
                    border: none;
                    border-radius: variables.$radius;
                    padding: 0.5rem 1.2rem;
                    color: white;
                    font-weight: bold;
                    cursor: pointer;
                    font-size: 0.9rem;

                    &:hover {
                        background: colors.$accent-hover;
                        transform: translateY(-1px);
                    }

                    &:active {
                        transform: translateY(0);
                    }
                }
            }
        }

        .filter-wrapper {
            @include mixins.flex-center;
            gap: 0.5rem;

            @at-root .custom-dropdown {
                position: relative;
                display: inline-flex;
                width: fit-content;
                min-width: 9rem;

                .dropdown-trigger {
                    @include mixins.flex-between;
                    @include mixins.focus-ring;
                    justify-content: space-evenly;
                    background: colors.$bg-card;
                    border: variables.$border-light;
                    transition: variables.$transition-smooth;
                    color: colors.$text-primary;
                    border-radius: variables.$radius;
                    padding: 0.5rem 1rem;
                    min-width: inherit;
                    height: 2.25rem;
                    font-size: 0.875rem;
                    font-weight: 500;
                    cursor: pointer;
                    gap: 0.75rem;
                    user-select: none;

                    &:hover {
                        border-color: colors.$accent;
                        background: functions.alpha(colors.$accent, 0.05);
                    }

                    .dropdown-selected-text {
                        display: inline-flex;
                        justify-content: center;
                        gap: 0.5rem;
                        align-items: center;
                        white-space: nowrap;
                        flex: 0 0 auto;

                        &.status-badge {
                            &::before,
                            &::after {
                                display: none;
                            }
                        }

                        div {
                            @include mixins.flex-center;
                            gap: 0.5rem;
                        }
                    }

                    .dropdown-arrow {
                        transition: variables.$transition-smooth;
                        display: inline-flex;
                        align-items: center;
                        flex-shrink: 0;
                    }
                }

                .dropdown-menu {
                    background: colors.$bg-card;
                    border: variables.$border-light;
                    transition: variables.$transition-smooth;
                    position: absolute;
                    top: calc(100% + 8px);
                    left: 0;
                    width: 100%;
                    border-radius: 14px;
                    padding: 0.5rem;
                    z-index: 100;
                    opacity: 0;
                    visibility: hidden;
                    transform: translateY(-6px) scale(0.98);
                    box-shadow:
                        0 12px 28px rgba(0, 0, 0, 0.4),
                        0 0 0 1px rgba(255, 255, 255, 0.05) inset;
                    backdrop-filter: blur(0px);

                    .dropdown-option {
                        @include mixins.flex-center;
                        @include mixins.focus-ring;
                        justify-content: flex-start;
                        color: colors.$text-primary;
                        transition: all 0.12s ease;
                        width: 100%;
                        padding: 0.6rem 0.8rem;
                        margin-bottom: 0.25rem;
                        background: transparent;
                        border: none;
                        border-radius: 10px;
                        font-size: 0.85rem;
                        font-weight: 450;
                        cursor: pointer;
                        text-align: left;
                        gap: 0.5rem;
                        user-select: none;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;

                        &:last-child {
                            margin-bottom: 0;
                        }

                        &:hover {
                            background: functions.alpha(colors.$accent, 0.12);
                        }

                        &.active {
                            background: functions.alpha(colors.$accent, 0.08);
                            color: colors.$accent;

                            &::after {
                                content: "✓";
                                font-size: 0.9rem;
                                font-weight: 600;
                                margin-left: auto;
                                color: colors.$accent;
                            }
                        }

                        &.is-all {
                            color: colors.$text-secondary;
                            font-weight: 400;

                            &:hover {
                                background: functions.alpha(colors.$accent, 0.05);
                                color: colors.$text-primary;
                            }
                        }

                        .status-badge {
                            &::before,
                            &::after {
                                display: none;
                            }
                        }
                    }
                }

                &#pagination-dropdown {
                    min-width: 5rem;
                }

                &.open {
                    .dropdown-menu {
                        opacity: 1;
                        visibility: visible;
                        transform: translateY(0) scale(1);
                    }

                    .dropdown-arrow {
                        transform: rotate(-90deg);
                    }
                }
            }
        }
    }

    .game-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.9rem;
        min-width: 91.5rem;

        thead {
            tr {
                th {
                    padding: 1rem 1.25rem;
                    text-align: left;
                    border-bottom: variables.$border-light;
                    width: min-content;
                    height: 1.75rem;
                    background-color: colors.$gray-800;
                    color: colors.$text-primary;
                    font-weight: 600;
                    letter-spacing: 0.05rem;
                    cursor: default;
                    font-size: 0.95rem;

                    &::selection {
                        color: colors.$text-primary;
                        background: functions.alpha(colors.$accent, 0.5);
                    }

                    &.sortable {
                        cursor: pointer;
                        transition: variables.$transition-smooth;

                        i {
                            color: colors.$accent;
                            font-size: 1rem;
                            margin-left: 0.4rem;
                            width: 1.05rem;
                            height: 1.05rem;
                            opacity: 0.5;
                        }

                        &:hover {
                            background: functions.alpha(colors.$accent, 0.1);

                            i {
                                opacity: 1;
                            }
                        }
                    }

                    &.active {
                        i {
                            opacity: 1;
                        }
                    }
                }
            }
        }

        tbody {
            tr {
                transition: variables.$transition-smooth;
                height: 3.75rem;

                td {
                    border-bottom: variables.$border-light;
                    color: colors.$text-secondary;
                    padding: 1rem 1.25rem;
                    text-align: left;
                    width: min-content;
                    height: 1.75rem;

                    .platforms {
                        display: flex;
                        gap: 0.4rem;

                        @at-root .platform {
                            @include mixins.flex-center;
                            display: inline-flex;
                            padding: 0.2rem 0.5rem;
                            border-radius: 0.25rem;
                            font-size: 0.75rem;
                            font-weight: 600;
                            line-height: 150%;
                            user-select: none;

                            &.nsw {
                                @include mixins.status-badge(
                                    colors.$status-error,
                                    functions.alpha(colors.$status-error, 0.1),
                                    functions.alpha(colors.$status-error, 0.2)
                                );
                            }

                            &.pc {
                                @include mixins.status-badge(
                                    colors.$blue-500,
                                    functions.alpha(colors.$blue-500, 0.1),
                                    functions.alpha(colors.$blue-500, 0.2)
                                );
                            }

                            &.xsx {
                                @include mixins.status-badge(
                                    colors.$status-success,
                                    functions.alpha(colors.$status-success, 0.1),
                                    functions.alpha(colors.$status-success, 0.2)
                                );
                            }

                            &.ps4 {
                                color: #e50bf5;
                                background: functions.alpha(#f805f0, 0.1);
                                border: 1px solid functions.alpha(#f50bed, 0.2);
                            }

                            &.ps5 {
                                color: #0006ff;
                                background: functions.alpha(#0006ff, 0.1);
                                border: 1px solid functions.alpha(#0006ff, 0.2);
                            }
                        }
                    }

                    .rating-container {
                        display: flex;
                        align-items: center;
                        gap: 0.6rem;

                        .rating {
                            .rating-value {
                                font-weight: 600;
                                color: colors.$text-primary;
                                user-select: none;
                            }

                            .rating-max {
                                font-size: 0.7rem;
                                color: colors.$text-secondary;
                                user-select: none;
                            }

                            .rating-unrated {
                                padding: 0 0.16rem;
                                font-weight: 600;
                                color: colors.$text-secondary;
                                opacity: 0.6;
                                user-select: none;
                            }
                        }

                        .progress-bar {
                            flex: 1;
                            background: colors.$gray-600;
                            border-radius: variables.$radius;
                            height: 0.35rem;
                            overflow: hidden;
                            min-width: 5rem;

                            .progress-fill {
                                transition: variables.$transition-smooth;
                                height: 100%;
                                border-radius: variables.$radius;

                                &.high {
                                    background: colors.$status-success;
                                }

                                &.medium {
                                    background: colors.$status-warning;
                                }

                                &.low {
                                    background: colors.$status-error;
                                }
                            }
                        }
                    }

                    @at-root .status-badge {
                        display: inline-block;
                        padding: 0.25rem 0.75rem;
                        border-radius: variables.$radius-lg;
                        font-size: 0.75rem;
                        font-weight: 600;
                        text-align: center;
                        user-select: none;
                        position: relative;

                        &::before {
                            content: "";
                            opacity: 0;
                            position: absolute;
                            bottom: -25%;
                            left: 50%;
                            transform: translateX(-50%);
                            border-width: 7px;
                            border-style: solid;
                            border-color: transparent transparent colors.$bg-sidebar transparent;
                            z-index: 1000;
                            transition: opacity 0.3s ease;
                        }

                        &::after {
                            content: attr(stock);
                            opacity: 0;
                            position: absolute;
                            bottom: -125%;
                            left: 50%;
                            transform: translateX(-50%);
                            background: colors.$bg-sidebar;
                            color: colors.$text-primary;
                            padding: 0.25rem 0.5rem;
                            border-radius: 4px;
                            font-size: 0.9rem;
                            width: auto;
                            z-index: 1000;
                            transition: opacity 0.3s ease;
                        }

                        &:hover {
                            &::after,
                            &::before {
                                opacity: 1;
                            }
                        }

                        &.in-stock {
                            @include mixins.status-badge(
                                colors.$status-success,
                                functions.alpha(colors.$status-success, 0.1),
                                functions.alpha(colors.$status-success, 0.2)
                            );
                        }

                        &.low-stock {
                            @include mixins.status-badge(
                                colors.$status-warning,
                                functions.alpha(colors.$status-warning, 0.1),
                                functions.alpha(colors.$status-warning, 0.2)
                            );
                        }

                        &.out-of-stock {
                            @include mixins.status-badge(
                                colors.$status-error,
                                functions.alpha(colors.$status-error, 0.1),
                                functions.alpha(colors.$status-error, 0.2)
                            );
                        }
                    }

                    .actions {
                        display: flex;
                        gap: 0.5rem;

                        .action-btn {
                            @include mixins.focus-ring;
                            background: transparent;
                            border: none;
                            padding: 0.3rem 0.8rem;
                            border-radius: 6px;
                            font-size: 0.75rem;
                            font-weight: 500;
                            cursor: pointer;
                            transition: all 0.2s ease;
                            user-select: none;

                            &.edit {
                                color: colors.$accent;
                                background: functions.alpha(colors.$accent, 0.1);
                                border: 1px solid functions.alpha(colors.$accent, 0.2);

                                &:hover {
                                    background: colors.$accent;
                                    color: white;
                                }
                            }

                            &.delete {
                                color: colors.$status-error;
                                background: functions.alpha(colors.$status-error, 0.1);
                                border: 1px solid functions.alpha(colors.$status-error, 0.2);

                                &:hover {
                                    background: colors.$status-error;
                                    color: white;
                                }
                            }
                        }
                    }

                    &::selection {
                        color: colors.$text-primary;
                        background: functions.alpha(colors.$accent, 0.35);
                    }
                }

                &.skeleton-row {
                    td {
                        padding: 1rem 1.25rem;

                        .skeleton {
                            height: 0.85rem;
                            background: linear-gradient(
                                90deg,
                                colors.$gray-600 0%,
                                functions.alpha(colors.$gray-200, 0.15) 50%,
                                colors.$gray-600 100%
                            );
                            background-size: 200% 100%;
                            animation: skeleton-shimmer 1.4s ease-in-out infinite;
                            border-radius: 4px;

                            &.skeleton-sm {
                                width: 3rem;
                            }

                            &.skeleton-md {
                                width: 6rem;
                            }

                            &.skeleton-lg {
                                width: 10rem;
                            }

                            &.skeleton-chip {
                                width: 2.25rem;
                                height: 1.5rem;
                                border-radius: 0.25rem;
                            }

                            &.skeleton-badge {
                                width: 4.5rem;
                                height: 1.5rem;
                                border-radius: variables.$radius-lg;
                            }

                            &.skeleton-btn {
                                width: 3rem;
                                height: 1.75rem;
                                border-radius: 6px;

                                &:last-child {
                                    width: 4rem;
                                }
                            }

                            &.skeleton-rating-text {
                                width: 3rem;
                            }

                            &.skeleton-bar {
                                flex: 1;
                                min-width: 5rem;
                                height: 0.35rem;
                                border-radius: variables.$radius;
                            }

                            @media (prefers-reduced-motion: reduce) {
                                animation: none;
                                background: colors.$gray-600;
                            }
                        }

                        .skeleton-flex,
                        .skeleton-flex-platforms {
                            display: flex;
                        }

                        .skeleton-flex {
                            gap: 0.5rem;
                        }

                        .skeleton-flex-platforms {
                            gap: 0.4rem;
                        }

                        .skeleton-rating {
                            display: flex;
                            align-items: center;
                            gap: 0.6rem;
                            width: 100%;
                        }
                    }
                }

                &.state-row {
                    td {
                        padding: 3rem 1rem;
                        text-align: center;

                        .state-content {
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            justify-content: center;
                            gap: 1rem;
                            max-width: 30rem;
                            margin: 0 auto;

                            .icon-wrapper {
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                width: 3.5rem;
                                height: 3.5rem;
                                background: functions.alpha(colors.$accent, 0.1);
                                border-radius: 50%;
                                margin-bottom: 0.5rem;

                                i {
                                    font-size: 1.5rem;
                                    color: colors.$accent;
                                }
                            }

                            h3 {
                                font-size: 1.2rem;
                                font-weight: 600;
                                color: colors.$text-primary;
                                margin: 0;
                            }

                            p {
                                font-size: 0.9rem;
                                color: colors.$text-secondary;
                                line-height: 1.5;
                                margin: 0 0 0.5rem 0;
                            }

                            .empty-btn {
                                background: colors.$accent;
                                color: white;
                                border: none;
                                border-radius: variables.$radius;
                                padding: 0.6rem 1.5rem;
                                font-size: 0.9rem;
                                font-weight: 600;
                                cursor: pointer;
                                transition: variables.$transition-smooth;

                                &:hover {
                                    background: colors.$accent-hover;
                                    transform: translateY(-1px);
                                    box-shadow: 0 4px 12px functions.alpha(colors.$accent, 0.3);
                                }

                                &:active {
                                    transform: translateY(0);
                                }

                                &:focus-visible {
                                    @include mixins.focus-ring;
                                }
                            }
                        }
                    }

                    &.error-state {
                        .state-content {
                            .icon-wrapper {
                                background: functions.alpha(colors.$status-error, 0.1);
                                border-color: functions.alpha(colors.$status-error, 0.2);

                                i {
                                    color: colors.$status-error;
                                }
                            }

                            .empty-btn {
                                background: colors.$status-error;

                                &:hover {
                                    background: #dc2626; // A darker red for hover
                                    box-shadow: 0 4px 12px functions.alpha(colors.$status-error, 0.3);
                                }
                            }
                        }
                    }
                }

                &:not(.state-row):hover {
                    background: functions.alpha(colors.$accent, 0.05);
                }
            }
        }
    }

    .table-footer {
        @include mixins.flex-between;
        padding-top: 1rem;
        gap: 1rem;

        .pagination-info {
            background: colors.$bg-card;
            padding: 0.4rem 1rem;
            border-radius: variables.$radius-lg;
            border: 1px solid colors.$border-divider;
            font-size: 0.85rem;
            color: colors.$text-secondary;

            span {
                font-weight: 700;
                font-size: 0.9rem;
                color: colors.$text-primary;
                background: functions.alpha(colors.$accent, 0.1);
                padding: 0.1rem 0.4rem;
                border-radius: 6px;
                margin: 0 0.1rem;
            }
        }

        .pagination-controls {
            display: flex;
            align-items: center;
            gap: 1rem;

            .per-page {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                font-size: 0.85rem;
                color: colors.$text-secondary;

                #pagination-dropdown .dropdown-menu {
                    bottom: calc(100% + 8px);
                    top: unset;
                    transform: scale(0.98);
                }
            }

            .page-controls {
                display: flex;
                align-items: center;

                .page-btn {
                    background: colors.$bg-card;
                    border: 1px solid colors.$border-divider;
                    border-radius: 6px;
                    padding: 0.3rem 0.8rem;
                    color: colors.$text-primary;
                    font-size: 0.85rem;
                    cursor: pointer;
                    transition: all 0.2s ease;

                    &:hover:not(:disabled) {
                        border-color: colors.$accent;
                        color: colors.$accent;
                        background: functions.alpha(colors.$accent, 0.05);
                    }

                    &:focus-visible:not(:disabled) {
                        outline: none;
                        box-shadow:
                            0 0 0 2px colors.$bg-card,
                            0 0 0 4px colors.$accent;
                    }

                    &:disabled {
                        opacity: 0.4;
                        cursor: not-allowed;
                    }

                    &:first-child {
                        border-top-right-radius: 0;
                        border-bottom-right-radius: 0;
                    }

                    &:last-child {
                        border-top-left-radius: 0;
                        border-bottom-left-radius: 0;
                    }

                    i {
                        font-size: 1.25rem;
                    }
                }
            }
        }
    }
}

.modal-overlay {
    display: flex;
    flex-direction: column;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    backdrop-filter: blur(1.25px);
    z-index: 2000;
    justify-content: center;
    align-items: center;
    padding: 1rem;

    .modal-content {
        background: colors.$bg-card;
        border-radius: 0.75rem;
        width: 100%;
        max-width: 40rem;
        max-height: 95vh;
        height: auto;
        overflow-y: auto;
        border: 1px solid colors.$border-divider;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);

        .modal-header {
            display: flex;
            position: sticky;
            top: 0;
            justify-content: space-between;
            align-items: center;
            padding: 1.25rem 1.5rem;
            background: colors.$bg-card;
            border-bottom: 1px solid colors.$border-divider;

            h2 {
                margin: 0;
                font-size: 1.5rem;
                color: colors.$text-primary;
            }

            .modal-close {
                background: transparent;
                border: none;
                cursor: pointer;
                color: colors.$text-secondary;
                width: 2.25rem;
                height: 2.25rem;
                border-radius: variables.$radius;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 2rem;
                transition: variables.$transition-smooth;

                &:hover {
                    color: colors.$status-error;
                    background: functions.alpha(colors.$status-error, 0.1);
                }

                &:focus-visible {
                    @include mixins.focus-ring(colors.$bg-card, colors.$status-error);
                }
            }
        }

        form {
            padding: 1.5rem;

            .form-group {
                margin-bottom: 1.2rem;

                label {
                    display: block;
                    margin-bottom: 0.4rem;
                    font-weight: 600;
                    color: colors.$text-primary;
                    font-size: 0.9rem;

                    .required {
                        font-weight: 400;
                        color: functions.alpha(colors.$status-error, 0.8);
                    }
                }

                input,
                select {
                    width: 100%;
                    padding: 0.6rem 0.8rem;
                    background: colors.$bg-sidebar;
                    border: 1px solid colors.$border-divider;
                    border-radius: variables.$radius;
                    color: colors.$text-primary;
                    font-size: 0.9rem;
                    transition: variables.$transition-fast;
                    outline: none;
                    box-shadow: none;

                    &:focus-visible {
                        border-color: colors.$accent;
                        box-shadow: 0 0 0 2px functions.alpha(colors.$accent, 0.3);
                    }
                }

                input {
                    &:not([type="checkbox"]) {
                        &:user-valid {
                            border-color: colors.$status-success;
                            box-shadow: 0 0 0 2px functions.alpha(colors.$status-success, 0.3);
                        }

                        &:user-invalid {
                            border-color: colors.$status-error;
                            box-shadow: 0 0 0 2px functions.alpha(colors.$status-error, 0.3);
                        }
                    }

                    &:active {
                        &::placeholder {
                            content: "";
                        }
                    }

                    &::-webkit-outer-spin-button,
                    &::-webkit-inner-spin-button {
                        -webkit-appearance: none;
                        margin: 0;
                    }
                }

                &.platform-row {
                    display: flex;
                    align-items: center;
                    gap: 1.25rem;
                    margin-bottom: 1.5rem;

                    label {
                        margin-bottom: 0;
                        white-space: nowrap;
                    }

                    .platform-checkboxes {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 0.6rem;
                        margin-top: 0;

                        .platform-label {
                            cursor: pointer;
                            position: relative;

                            input[type="checkbox"] {
                                position: absolute;
                                opacity: 0;
                                width: 1px;
                                height: 1px;
                                pointer-events: none;
                            }

                            .platform {
                                display: inline-flex;
                                align-items: center;
                                justify-content: center;
                                transition: variables.$transition-smooth;
                            }

                            input:not(:checked) + .platform {
                                opacity: 1;
                                background: transparent;
                                border-color: colors.$border-divider;
                                color: colors.$text-secondary;
                                filter: none;
                            }

                            input:not(:checked) + .platform:hover {
                                color: colors.$text-primary;

                                border-color: functions.alpha(colors.$text-primary, 0.3);

                                background: functions.alpha(colors.$text-primary, 0.06);

                                transform: translateY(-1px);
                            }

                            input:checked + .platform {
                                opacity: 1;
                                filter: grayscale(0%);
                            }

                            input:focus-visible + .platform {
                                opacity: 1;
                                filter: grayscale(0%);
                                outline: none;
                                box-shadow:
                                    0 0 0 2px colors.$bg-card,
                                    0 0 0 4px colors.$accent;
                            }
                        }
                    }
                }
            }

            .form-grid {
                display: grid;
                grid-template-columns: 1fr 1fr 1fr;
                gap: 1.25rem;
                margin-bottom: 1.2rem;

                .form-group {
                    margin-bottom: 0;
                }
            }

            .form-actions {
                display: flex;
                justify-content: flex-end;
                gap: 1rem;
                margin-top: 2rem;
                padding-top: 1.25rem;
                border-top: 1px solid colors.$border-divider;

                .cancel-btn,
                .save-btn {
                    padding: 0.5rem 1.2rem;
                    border-radius: variables.$radius;
                    font-weight: bold;
                    cursor: pointer;
                    border: none;
                }

                .cancel-btn {
                    background: transparent;
                    border: 1px solid colors.$border-divider;
                    color: colors.$text-secondary;
                    padding: 0.5rem 1.2rem;
                    border-radius: variables.$radius;
                    transition: variables.$transition-smooth;

                    &:hover {
                        color: colors.$status-error;
                        border-color: colors.$status-error;
                        background: functions.alpha(colors.$status-error, 0.05);
                    }

                    &:focus-visible {
                        @include mixins.focus-ring(colors.$bg-card, colors.$status-error);
                    }
                }

                .save-btn {
                    @include mixins.flex-center;
                    display: inline-flex;
                    min-width: 8rem;
                    color: colors.$text-primary;
                    background: colors.$accent;
                    transition: variables.$transition-smooth;

                    .spinner {
                        display: inline-block;
                        width: 1.2rem;
                        height: 1.2rem;
                        border: 2px solid rgba(255, 255, 255, 0.3);
                        border-top-color: colors.$text-primary;
                        border-radius: 50%;
                        animation: spin 0.6s linear infinite;
                    }

                    &:not(:disabled):hover {
                        background: colors.$accent-hover;
                        transform: translateY(-1px);
                        box-shadow: 0 4px 12px functions.alpha(colors.$accent, 0.3);
                    }

                    &:not(:disabled):active {
                        transform: translateY(0);
                    }

                    &:focus-visible {
                        @include mixins.focus-ring;
                    }

                    &:disabled {
                        opacity: 0.5;
                        cursor: not-allowed;
                    }
                }
            }
        }
    }
}

@keyframes skeleton-shimmer {
    0% {
        background-position: 200% 0;
    }

    100% {
        background-position: -200% 0;
    }
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}

.fade-enter-active,
.fade-leave-active {
    transition: variables.$transition-fast;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

.fade-enter-active .modal-content,
.fade-leave-active .modal-content {
    transition: variables.$transition-fast;
}

.fade-enter-from .modal-content,
.fade-leave-to .modal-content {
    transform: scale(0.98);
}
</style>
