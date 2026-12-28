import type { SchemaTypeProfile, SchemaValidationProfile } from './profile.js';

const ARTICLE_TYPES: SchemaTypeProfile = {
  required: ['headline'],
  recommended: ['author', 'image', 'datePublished', 'dateModified', 'publisher'],
  propertyTypes: {
    headline: ['string'],
    author: ['entity', 'string', 'array'],
    image: ['url', 'array'],
    datePublished: ['date', 'dateTime'],
    dateModified: ['date', 'dateTime'],
    publisher: ['entity'],
    articleBody: ['string'],
  },
};

/**
 * Default validation profile: "google-rich-results" 1.0.0.
 * Scope is deliberately limited to supported types/properties; unsupported
 * schema.org types are reported as heuristic only (see rule 4).
 */
export const GOOGLE_RICH_RESULTS_PROFILE: SchemaValidationProfile = {
  id: 'google-rich-results',
  version: '1.0.0',
  description: 'Supported rich-result types and properties validated by YogiNetwork Auditor.',
  types: {
    Organization: {
      required: ['name', 'url'],
      recommended: ['logo', 'sameAs', 'contactPoint'],
      propertyTypes: {
        name: ['string'],
        url: ['url'],
        logo: ['url', 'entity'],
        sameAs: ['array', 'url'],
        telephone: ['string'],
        email: ['string'],
      },
    },
    LocalBusiness: {
      required: ['name', 'address', 'telephone'],
      recommended: ['url', 'openingHoursSpecification', 'priceRange', 'geo'],
      propertyTypes: {
        name: ['string'],
        url: ['url'],
        address: ['entity'],
        telephone: ['string'],
        openingHoursSpecification: ['array', 'entity'],
        priceRange: ['string'],
        geo: ['entity'],
      },
    },
    WebSite: {
      required: ['name', 'url'],
      propertyTypes: { name: ['string'], url: ['url'] },
    },
    Product: {
      required: ['name', 'image'],
      recommended: ['description', 'brand', 'sku', 'offers', 'aggregateRating', 'review'],
      propertyTypes: {
        name: ['string'],
        image: ['url', 'array'],
        description: ['string'],
        brand: ['string', 'entity'],
        sku: ['string'],
        offers: ['entity', 'array'],
        aggregateRating: ['entity'],
        review: ['entity', 'array'],
      },
    },
    Article: ARTICLE_TYPES,
    NewsArticle: ARTICLE_TYPES,
    BlogPosting: ARTICLE_TYPES,
    BreadcrumbList: {
      required: ['itemListElement'],
      propertyTypes: { itemListElement: ['array'] },
    },
    ListItem: {
      required: ['position', 'name'],
      propertyTypes: {
        position: ['number', 'string'],
        name: ['string'],
        item: ['entity', 'url'],
      },
    },
    Offer: {
      required: ['price', 'priceCurrency'],
      recommended: ['availability', 'url'],
      propertyTypes: {
        price: ['number', 'string'],
        priceCurrency: ['string'],
        availability: ['string', 'url'],
        url: ['url'],
      },
    },
    AggregateRating: {
      required: ['ratingValue', 'reviewCount'],
      recommended: ['bestRating', 'worstRating'],
      propertyTypes: {
        ratingValue: ['number', 'string'],
        reviewCount: ['number', 'string'],
        ratingCount: ['number', 'string'],
        bestRating: ['number', 'string'],
        worstRating: ['number', 'string'],
      },
    },
    Review: {
      required: ['reviewRating', 'author'],
      propertyTypes: { reviewRating: ['entity'], author: ['entity', 'string'] },
    },
    Rating: {
      required: ['ratingValue'],
      propertyTypes: {
        ratingValue: ['number', 'string'],
        bestRating: ['number', 'string'],
        worstRating: ['number', 'string'],
      },
    },
    PostalAddress: {
      required: ['streetAddress', 'addressLocality', 'postalCode'],
      recommended: ['addressCountry'],
      propertyTypes: {
        streetAddress: ['string'],
        addressLocality: ['string'],
        addressRegion: ['string'],
        postalCode: ['string'],
        addressCountry: ['string'],
      },
    },
    Person: {
      required: ['name'],
      recommended: ['url', 'sameAs'],
      propertyTypes: { name: ['string'], url: ['url'], sameAs: ['array', 'url'] },
    },
    Event: {
      required: ['name', 'startDate', 'location'],
      recommended: ['endDate', 'image', 'offers'],
      propertyTypes: {
        name: ['string'],
        startDate: ['date', 'dateTime'],
        endDate: ['date', 'dateTime'],
        location: ['entity', 'string'],
        image: ['url', 'array'],
        offers: ['entity', 'array'],
      },
    },
    FAQPage: {
      required: ['mainEntity'],
      propertyTypes: { mainEntity: ['array'] },
    },
    VideoObject: {
      required: ['name', 'description', 'thumbnailUrl', 'uploadDate'],
      propertyTypes: {
        name: ['string'],
        description: ['string'],
        thumbnailUrl: ['url', 'array'],
        uploadDate: ['date', 'dateTime'],
        duration: ['string'],
      },
    },
  },
  knownTypes: [
    'Thing', 'CreativeWork', 'WebPage', 'ImageObject', 'VideoObject', 'Brand', 'Place',
    'ContactPoint', 'SearchAction', 'EntryPoint', 'Question', 'Answer', 'HowTo',
    'GeoCoordinates', 'OpeningHoursSpecification', 'QuantitativeValue', 'MenuItem',
  ],
};
