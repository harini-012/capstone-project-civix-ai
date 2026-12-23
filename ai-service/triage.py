"""Small offline baseline for the capstone. Labels are synthetic examples."""
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

EXAMPLES = {
    "Public Grievance": ["complaint not answered by public service office", "delay in processing a civic service request", "officer refused to accept my grievance", "appeal against closure of citizen complaint"],
    "Education": ["school entrance unsafe for students", "broken classroom desks public school", "school scholarship application pending", "teacher shortage at government school"],
    "Healthcare": ["clinic has no medicine", "public hospital appointment unavailable", "broken equipment in health centre", "vaccination service at local clinic"],
    "Government Schemes & Finance": ["pension payment missing", "government scheme subsidy delayed", "benefit application status pending", "public funds reimbursement payment"],
    "Transport & Infrastructure": ["street light is not working", "pothole on the road", "waterlogging from blocked storm drain", "damaged footpath near bus stop"],
    "Agriculture": ["crop disease affecting farmers", "fertilizer supply unavailable", "irrigation canal to farm blocked", "farm seed distribution delayed"],
    "Disaster & Emergency Management": ["flood evacuation shelter unavailable", "cyclone relief supplies missing", "landslide blocking emergency access", "disaster rescue support requested"],
    "Employment & Skill Development": ["job placement centre registration delayed", "skills training course application", "employment exchange registration", "vocational apprenticeship opportunity"],
    "Land & Property Administration": ["wrong owner name in land records", "property survey boundary dispute", "land title document missing", "building permit property application pending"],
    "Environmental Monitoring": ["uncollected garbage on the street", "factory air pollution smoke", "illegal dumping of solid waste", "industrial discharge polluting the river"],
}


@lru_cache(maxsize=1)
def routing_model():
    texts = [text for examples in EXAMPLES.values() for text in examples]
    labels = [name for name, examples in EXAMPLES.items() for _ in examples]
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)
    model = LogisticRegression(C=20, max_iter=500)
    model.fit(vectorizer.fit_transform(texts), labels)
    return vectorizer, model


def recommend(text):
    vectorizer, model = routing_model()
    features = vectorizer.transform([text])
    if features.nnz == 0:
        return None
    scores = model.predict_proba(features)[0]
    best, second = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:2]
    if scores[best] < 0.42 or scores[best] - scores[second] < 0.13:
        return None
    return str(model.classes_[best])


def similarity(text, candidates):
    if not candidates:
        return []
    features = TfidfVectorizer(analyzer="char", ngram_range=(3, 5)).fit_transform([text, *candidates])
    return (features[1:] @ features[0].T).toarray().ravel().tolist()